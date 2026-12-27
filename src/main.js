import { Actor, Dataset, log } from 'apify';

import {
    ACCEPTED_FORMS,
    buildRequest,
    buildSearchRequest,
    COLLECTION_LIMIT,
    createClient,
    fetchJson,
    InputError,
    marketFromHost,
    MARKETS,
    normalizeDeal,
    PAGE_LIMIT,
    parseTarget,
    passesFilters,
    sortRows,
} from './dealseek.js';

const DEFAULTS = {
    maxItems: 20,
    maxPages: 5,
    sortBy: 'recommended',
    market: 'SA',
};

const toList = (value) => {
    if (Array.isArray(value)) return value.map((item) => String(item ?? '').trim()).filter(Boolean);
    if (typeof value === 'string' && value.trim()) return [value.trim()];
    return [];
};

const targetKey = (target) => JSON.stringify(target);

function describeTarget(target) {
    if (target.kind === 'search') return `search "${target.query}"`;
    if (target.kind === 'collection') return `collection ${target.slug}`;
    if (target.kind === 'brand') return `brand ${target.name}`;
    if (target.kind === 'asin') return `ASIN ${target.asin}`;
    return `${target.feed} feed`;
}

async function main() {
    const input = (await Actor.getInput()) ?? {};

    const startUrls = toList(input.startUrls);
    const query = typeof input.query === 'string' ? input.query.trim() : '';
    const category = typeof input.category === 'string' ? input.category.trim() : '';

    const targets = [];
    const seenTargets = new Set();
    const addTarget = (target) => {
        const key = targetKey(target);
        if (seenTargets.has(key)) return;
        seenTargets.add(key);
        targets.push(target);
    };

    const parsedStartTargets = query ? [] : startUrls.map(parseTarget);
    const startsAreCollectionsOnly =
        parsedStartTargets.length > 0 && parsedStartTargets.every((target) => target.kind === 'collection');

    // A supplied query wins over URLs: the schema also ships a default URL, so mixing both would
    // silently append a collection to every keyword run. A category also wins over the default
    // collection because collections do not support category filtering.
    if (query) {
        targets.push({ kind: 'search', query });
    } else if (category && (!parsedStartTargets.length || startsAreCollectionsOnly)) {
        addTarget({ kind: 'feed', feed: 'explore', category });
    } else if (parsedStartTargets.length) {
        for (const target of parsedStartTargets) addTarget(target);
    }

    if (!targets.length) {
        throw new InputError(
            `Nothing to scrape. Provide a start URL, a query, or a category. Accepted start URLs: ${ACCEPTED_FORMS}`,
        );
    }

    const defaultMarket = String(input.market ?? DEFAULTS.market)
        .trim()
        .toUpperCase();
    if (!MARKETS[defaultMarket]) {
        throw new InputError(
            `Market "${defaultMarket}" is not supported. Use one of: ${Object.keys(MARKETS).join(', ')}.`,
        );
    }

    // Each URL keeps its own market, so one run can compare marketplaces.
    for (const target of targets) {
        target.market = marketFromHost(target.host) ?? defaultMarket;
        if (!MARKETS[target.market]) {
            throw new InputError(`Market "${target.market}" is not supported.`);
        }
    }

    const maxItems = Number(input.maxItems) > 0 ? Number(input.maxItems) : DEFAULTS.maxItems;
    const maxPages = Number(input.maxPages) > 0 ? Number(input.maxPages) : DEFAULTS.maxPages;
    const sortBy = input.sortBy || DEFAULTS.sortBy;
    const filters = {
        onlyPromoCodes: input.onlyPromoCodes === true,
        onlyCoupons: input.onlyCoupons === true,
        minDiscountPercent: Number(input.minDiscountPercent) > 0 ? Number(input.minDiscountPercent) : 0,
    };

    const proxyConfiguration = input.proxyConfiguration
        ? await Actor.createProxyConfiguration(input.proxyConfiguration)
        : undefined;
    const client = await createClient({
        getProxyUrl: proxyConfiguration ? () => proxyConfiguration.newUrl() : undefined,
    });
    const seenDeals = new Set();
    let totalSaved = 0;

    const markets = [...new Set(targets.map((target) => target.market))];
    log.info(`Market(s) ${markets.join(', ')}, ${targets.length} source(s), up to ${maxItems} deals`);

    try {
        for (const target of targets) {
            if (totalSaved >= maxItems) break;
            const label = describeTarget(target);
            const siteHost = target.host || MARKETS[target.market].site;
            const pageSize = target.kind === 'collection' ? COLLECTION_LIMIT : PAGE_LIMIT;

            for (let page = 1; page <= maxPages; page++) {
                let request =
                    target.kind === 'search'
                        ? buildSearchRequest(target.query, { sortBy, page, market: target.market })
                        : buildRequest(target, { sortBy, page, market: target.market });

                if (target.kind !== 'collection' && category) {
                    const withCategory = new URL(request);
                    withCategory.searchParams.set('category', category);
                    request = withCategory.toString();
                }

                const response = await fetchJson(client, request, { market: target.market, siteHost });
                if (response.notFound) {
                    throw new InputError(
                        `DealSeek has no ${label}. Check the URL or collection slug and try again.`,
                    );
                }
                if (!response.deals.length) break;

                const pageRows = [];
                for (const deal of response.deals) {
                    if (totalSaved + pageRows.length >= maxItems) break;
                    const row = normalizeDeal(deal, {
                        market: target.market,
                        currency: response.currency,
                        marketplaceId: response.marketplaceId,
                        siteHost,
                    });
                    if (!row) continue;

                    const key = row.dealId || row.asin;
                    if (seenDeals.has(key) || !passesFilters(row, filters)) continue;

                    seenDeals.add(key);
                    pageRows.push(row);
                }

                // Push every finished page so a later failure cannot lose earlier progress.
                if (pageRows.length) {
                    await Dataset.pushData(sortRows(pageRows, sortBy));
                    totalSaved += pageRows.length;
                    log.info(`Saved ${pageRows.length} deal(s) from ${label}. Total: ${totalSaved}/${maxItems}`);
                }

                if (totalSaved >= maxItems) break;
                if (response.hasNext === false || response.deals.length < pageSize) break;
            }
        }
    } finally {
        await client.close();
    }

    if (!totalSaved) {
        log.warning(
            'No deals matched. Try removing filters, lowering minDiscountPercent, changing the market, or a different collection.',
        );
    }
    log.info(`Done | saved=${totalSaved} | sources=${targets.length}`);
}

await Actor.init();
let exitCode = 0;
try {
    await main();
} catch (error) {
    exitCode = 1;
    if (error instanceof InputError) log.error(error.message);
    else log.exception(error, 'Scrape failed');
}
await Actor.exit({ exitCode });
