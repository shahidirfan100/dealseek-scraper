import { randomBytes } from 'node:crypto';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { log } from 'apify';
import { chromium } from 'patchright';

const API = 'https://newestdealflow.dealseek.com';
const API_US = 'https://api.dealseek.com';
export const PAGE_LIMIT = 99;
export const COLLECTION_LIMIT = 51;

const dealsBase = (market) => (market === 'US' ? API_US : API);

// Market codes accepted by the data API, with the Amazon storefront each one maps to.
export const MARKETS = {
    US: { domain: 'amazon.com', site: 'us.dealseek.com' },
    CA: { domain: 'amazon.ca', site: 'ca.dealseek.com' },
    UK: { domain: 'amazon.co.uk', site: 'uk.dealseek.com' },
    DE: { domain: 'amazon.de', site: 'de.dealseek.com' },
    FR: { domain: 'amazon.fr', site: 'fr.dealseek.com' },
    IT: { domain: 'amazon.it', site: 'it.dealseek.com' },
    ES: { domain: 'amazon.es', site: 'es.dealseek.com' },
    SA: { domain: 'amazon.sa', site: 'sa.dealseek.com' },
    AU: { domain: 'amazon.com.au', site: 'au.dealseek.com' },
    SG: { domain: 'amazon.sg', site: 'sg.dealseek.com' },
};

const SITE_HOSTS = Object.values(MARKETS).map((m) => m.site);

const ASIN_RE = /^[A-Z0-9]{10}$/;
const SLUG_RE = /^[a-z0-9][a-z0-9_:-]*$/i;

export class InputError extends Error {}

const ACCEPTED_FORMS = [
    'https://sa.dealseek.com/collections/top_50',
    'https://dealseek.com/promo-codes',
    'https://dealseek.com/brand/apple',
    'https://dealseek.com/dp/B07T5BN3P2',
    'B07T5BN3P2',
    'top_50',
    'airpods (as the query field)',
].join(', ');

export function parseTarget(raw) {
    const value = String(raw ?? '').trim();
    if (!value) throw new InputError(`Empty start URL. Accepted: ${ACCEPTED_FORMS}`);

    if (ASIN_RE.test(value.toUpperCase())) return { kind: 'asin', asin: value.toUpperCase() };
    if (SLUG_RE.test(value)) return { kind: 'collection', slug: value };

    let url;
    try {
        url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`);
    } catch {
        throw new InputError(`Cannot read "${raw}". Accepted: ${ACCEPTED_FORMS}`);
    }

    const host = url.hostname.toLowerCase();
    const isDealSeek = host === 'dealseek.com' || host.endsWith('.dealseek.com');
    if (!isDealSeek) throw new InputError(`"${raw}" is not a DealSeek URL. Accepted: ${ACCEPTED_FORMS}`);

    const segments = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
    const [first, second] = segments;

    if (first === 'collections' && second) return { kind: 'collection', slug: second, host };
    if (first === 'dp' && second) return { kind: 'asin', asin: second.toUpperCase(), host };
    if (first === 'brand' && second) return { kind: 'brand', name: second, host };
    if (first === 'promo-codes') return { kind: 'feed', feed: 'promo', host };
    if (!first || ['top', 'hot', 'deals', 'collections', 'name-brand-deals'].includes(first)) {
        return { kind: 'feed', feed: 'explore', host };
    }

    throw new InputError(`Unsupported DealSeek page "${url.pathname}". Accepted: ${ACCEPTED_FORMS}`);
}

export function marketFromHost(host) {
    if (!host) return undefined;
    const name = host.toLowerCase();
    if (name === 'dealseek.com' || name === 'www.dealseek.com') return 'US';
    const match = SITE_HOSTS.find((site) => site === name);
    return match ? Object.keys(MARKETS).find((code) => MARKETS[code].site === match) : undefined;
}

export function buildRequest(target, { sortBy, page = 1, market }) {
    const params = new URLSearchParams();
    let path;

    if (target.kind === 'collection') {
        path = `/collections/carousel/${encodeURIComponent(target.slug)}`;
        params.set('page', String(page));
        params.set('limit', String(COLLECTION_LIMIT));
    } else {
        path = '/deals';
        params.set('page', String(page));
        params.set('limit', String(PAGE_LIMIT));

        if (target.kind === 'asin') {
            params.set('asins', target.asin);
            params.set('feedSource', 'explore');
        } else if (target.kind === 'brand') {
            params.set('brandName', target.name);
            params.set('feedSource', 'explore');
        } else if (target.kind === 'feed' && target.feed === 'promo') {
            params.set('feedSource', 'explore');
        } else {
            params.set('feedSource', 'explore');
        }
        if (sortBy) params.set('sortBy', sortBy);
        params.set('hasCoupon', 'true');
    }

    const base = target.kind === 'collection' ? API : dealsBase(market);
    return `${base}${path}?${params}`;
}

export function buildSearchRequest(query, { sortBy, page = 1, market }) {
    const params = new URLSearchParams({
        page: String(page),
        limit: String(PAGE_LIMIT),
        feedSource: 'search',
        semantic_search: 'true',
        query,
        hasCoupon: 'true',
    });
    if (sortBy) params.set('sortBy', sortBy);
    return `${dealsBase(market)}/deals?${params}`;
}

function uuidv7() {
    const ts = Date.now().toString(16).padStart(12, '0');
    const rand = randomBytes(9).toString('hex');
    const variant = ((parseInt(rand[0], 16) % 4) + 8).toString(16);
    const hex = `${ts}7${rand.slice(0, 3)}${variant}${rand.slice(3, 6)}${rand.slice(6, 18)}`;
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const sleep = (ms) =>
    new Promise((resolve) => {
        setTimeout(resolve, ms);
    });

export function toProxyOptions(proxyUrl) {
    if (!proxyUrl) return undefined;
    const url = new URL(proxyUrl);
    return {
        server: `${url.protocol}//${url.host}`,
        ...(url.username ? { username: decodeURIComponent(url.username) } : {}),
        ...(url.password ? { password: decodeURIComponent(url.password) } : {}),
    };
}

export async function createClient({ getProxyUrl } = {}) {
    const anonymousId = uuidv7();
    let context;
    let page;
    let profileDir;
    let pageReady = false;
    const open = async () => {
        if (context) {
            await context.close().catch(() => {});
            if (profileDir) rmSync(profileDir, { recursive: true, force: true });
        }
        const proxy = toProxyOptions(await getProxyUrl?.());
        const usesUnblocker = (proxy?.username || '').toUpperCase().includes('UNBLOCKER');
        profileDir = mkdtempSync(join(tmpdir(), 'dealseek-'));
        context = await chromium.launchPersistentContext(profileDir, {
            channel: 'chrome',
            headless: false,
            noViewport: true,
            ignoreHTTPSErrors: usesUnblocker,
            args: ['--disable-web-security'],
            ...(proxy ? { proxy } : {}),
        });
        page = context.pages()[0] ?? (await context.newPage());
        pageReady = false;
    };
    await open();

    return {
        async fetch(url, { headers } = {}) {
            if (!pageReady) {
                await page.setExtraHTTPHeaders({});
                const { origin } = headers;
                await page.goto(`${origin || API}/collections/top_50`, {
                    waitUntil: 'domcontentloaded',
                    timeout: 30000,
                });
                await page
                    .waitForFunction(() => !/just a moment|attention required/i.test(document.title), null, {
                        timeout: 20000,
                    })
                    .catch(() => {});
                await page.waitForTimeout(1500);
                pageReady = true;
            }
            const { origin } = headers;
            const extra = {};
            if (headers['x-marketplace']) extra['x-marketplace'] = headers['x-marketplace'];
            if (origin) extra.origin = origin;
            await page.setExtraHTTPHeaders(extra);
            const result = await page.evaluate(
                async ({ targetUrl, marketplace, anonymousId: id }) => {
                    try {
                        const response = await fetch(targetUrl, {
                            headers: {
                                ...(marketplace ? { 'x-marketplace': marketplace } : {}),
                                'x-anonymous-id': id,
                            },
                        });
                        const body = await response.text();
                        return {
                            ok: true,
                            status: response.status,
                            contentType: response.headers.get('content-type') ?? '',
                            cfMitigated: response.headers.get('cf-mitigated') ?? '',
                            retryAfter: response.headers.get('retry-after') ?? '',
                            body,
                        };
                    } catch (error) {
                        return { ok: false, error: String(error) };
                    }
                },
                { targetUrl: url, marketplace: headers['x-marketplace'], anonymousId },
            );
            if (!result.ok) throw new Error(`Browser request failed: ${result.error}`);
            const responseHeaders = {
                'content-type': result.contentType,
                'cf-mitigated': result.cfMitigated,
                'retry-after': result.retryAfter,
            };
            return {
                status: result.status,
                ok: result.status >= 200 && result.status < 300,
                headers: { get: (name) => responseHeaders[name.toLowerCase()] ?? null },
                text: async () => result.body,
            };
        },
        async rotate() {
            await open();
        },
        async close() {
            if (context) await context.close().catch(() => {});
            if (profileDir) rmSync(profileDir, { recursive: true, force: true });
        },
    };
}

const MAX_RETRY_DELAY_MS = 10000;

function retryDelay(response, attempt) {
    const header = response.headers?.get?.('retry-after');
    let ms = header ? Number(header) : NaN;
    if (Number.isFinite(ms)) ms *= 1000;
    else if (header) {
        const at = Date.parse(header);
        ms = Number.isFinite(at) ? at - Date.now() : NaN;
    }
    if (!Number.isFinite(ms) || ms < 0) ms = 1000 * 2 ** (attempt - 1);
    return Math.min(ms, MAX_RETRY_DELAY_MS) + Math.floor(Math.random() * 250);
}

const CHALLENGE_RE =
    /just a moment|enable javascript and cookies|cf-chl|challenge-platform|attention required|cf-error-details|you have been blocked|error 1020/i;
const isChallenge = (response, body) =>
    response.headers?.get?.('cf-mitigated') === 'challenge' || CHALLENGE_RE.test(body);

export async function fetchJson(client, url, { market, siteHost, attempts = 5 } = {}) {
    const site = siteHost || MARKETS[market]?.site || 'dealseek.com';
    const headers = {
        'x-marketplace': market,
        origin: `https://${site}`,
    };
    let lastError;

    for (let attempt = 1; attempt <= attempts; attempt++) {
        let response;
        try {
            response = await client.fetch(url, { headers });
        } catch (error) {
            lastError = error;
            if (attempt < attempts) {
                log.warning(`Request failed (${error.message}), retrying ${attempt}/${attempts - 1}`);
                await sleep(retryDelay({}, attempt));
                await client.rotate?.();
                continue;
            }
            throw new Error(`DealSeek request failed: ${error.message}`);
        }

        if (response.status === 400) {
            const body = await response.text();
            if (/must name a supported marketplace/i.test(body)) {
                throw new InputError(
                    `Market "${market}" is not supported. Use one of: ${Object.keys(MARKETS).join(', ')}.`,
                );
            }
            throw new Error(`DealSeek request failed: HTTP 400: ${body.slice(0, 200)}`);
        }
        if (response.status === 404) return { notFound: true, status: 404 };
        if (response.status === 429 || response.status >= 500) {
            lastError = new Error(`HTTP ${response.status}`);
            if (attempt < attempts) {
                log.warning(`Request failed (${lastError.message}), retrying ${attempt}/${attempts - 1}`);
                await sleep(retryDelay(response, attempt));
                continue;
            }
            throw new Error(`DealSeek request failed: ${lastError.message}`);
        }

        let payload;
        if (response.status === 403 || response.ok) {
            const body = await response.text();
            const contentType = response.headers?.get?.('content-type') ?? '';
            const challenge = isChallenge(response, body);
            const html = /text\/html/i.test(contentType);
            if (challenge || (response.status === 403 && html) || (response.ok && html)) {
                lastError = new Error(
                    `DealSeek request failed: HTTP ${response.status} (${
                        challenge ? 'Cloudflare challenge' : 'HTML response'
                    }). Request headers or browser profile were rejected.`,
                );
                if (attempt < attempts) {
                    log.warning(`DealSeek challenge (HTTP ${response.status}), retrying ${attempt}/${attempts - 1}`);
                    await sleep(retryDelay(response, attempt));
                    await client.rotate?.();
                    continue;
                }
                throw lastError;
            }
            if (response.status === 403) throw new Error('DealSeek request failed: HTTP 403');
            try {
                payload = JSON.parse(body);
            } catch {
                const type = contentType ? `, ${contentType.split(';')[0]}` : '';
                throw new Error(`DealSeek returned invalid JSON (HTTP ${response.status}${type})`);
            }
        } else {
            throw new Error(`DealSeek request failed: HTTP ${response.status}`);
        }

        const listed = Array.isArray(payload) ? payload : (payload?.deals ?? payload?.data);
        if (!Array.isArray(listed)) {
            const keys = payload && typeof payload === 'object' ? Object.keys(payload).join(', ') : typeof payload;
            throw new Error(`Unexpected response shape from DealSeek (${keys}); no deal list found`);
        }
        return {
            deals: listed,
            hasNext: payload?.has_next,
            currency: payload?.currency,
            marketplaceId: payload?.marketplace_id,
        };
    }

    throw lastError;
}

const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);
const text = (value) => (typeof value === 'string' && value.trim() ? value.trim() : undefined);
const date = (value) => {
    const iso = text(value);
    return iso && !iso.startsWith('1970-01-01') ? iso : undefined;
};
const round = (value, digits = 2) =>
    typeof value === 'number' && Number.isFinite(value) ? Number(value.toFixed(digits)) : undefined;
const positive = (value) => (number(value) > 0 ? value : undefined);
const positiveRound = (value, digits = 2) => (number(value) > 0 ? round(value, digits) : undefined);

export function normalizeDeal(deal, { market, currency, marketplaceId, siteHost }) {
    const asin = text(deal.asin);
    if (!asin) return undefined;

    const codes = [...new Set([deal.promo_code, ...(deal.codes ?? [])].map(text).filter(Boolean))];
    const domain = MARKETS[market]?.domain ?? 'amazon.com';
    const dealHost = siteHost || MARKETS[market]?.site || 'dealseek.com';

    const row = {
        dealId: text(deal.deal_hash),
        asin,
        parentAsin: text(deal.parent_asin),
        title: text(deal.title),
        brandName: text(deal.brand_name),
        category: text(deal.category),
        subcategory: text(deal.subcategory),
        market,
        currency: text(currency),
        marketplaceId: text(marketplaceId),

        price: positive(deal.price),
        discountedPrice: positive(deal.discounted_price),
        listPrice: positive(deal.list_price),
        discountPercentage: round(deal.discount_percentage),
        stackingDiscountPercentage: round(deal.stacking_discount_percentage),
        priceDropPercentage: positiveRound(deal.price_drop_percentage),
        listPriceSavingsPercentage: positiveRound(deal.list_price_savings_percentage),

        promoCode: codes[0],
        couponValue: text(deal.coupon_value),
        hasPromoCode: deal.has_promo_code === true,
        hasCoupon: deal.has_coupon === true,
        hasLightningDeal: deal.has_lightning_deal === true,
        hasPriceDrop: deal.has_price_drop === true,
        hasBrandDeal: deal.has_brand_deal === true,
        discountTypes: Array.isArray(deal.discounts) && deal.discounts.length ? deal.discounts : undefined,

        merchantName: text(deal.merchant_name),
        merchantId: text(deal.merchant_id),
        isFba: deal.is_fba === true,
        isAmazonChoice: deal.is_amazon_choice === true,

        avgRating: positive(deal.avg_rating),
        ratingsCount: positive(deal.ratings_count),
        likesCount: positive(deal.likes_count),
        boughtPastMonth: positive(deal.bought_past_month),

        image: text(deal.image),
        color: text(deal.color),
        size: text(deal.size),
        availableSizes:
            Array.isArray(deal.available_sizes) && deal.available_sizes.length ? deal.available_sizes : undefined,

        dealUrl: `https://${dealHost}/dp/${asin}`,
        amazonUrl: `https://www.${domain}/dp/${asin}`,

        createdAt: date(deal.created_at),
        lastUpdated: date(deal.last_updated),
        expiredAt: date(deal.expired_at),
    };

    return Object.fromEntries(Object.entries(row).filter(([, value]) => value !== undefined));
}

export function passesFilters(row, { onlyPromoCodes, onlyCoupons, minDiscountPercent }) {
    if (onlyPromoCodes && !row.hasPromoCode) return false;
    if (onlyCoupons && !row.hasCoupon) return false;
    if (minDiscountPercent && !(row.discountPercentage >= minDiscountPercent)) return false;
    return true;
}

const SORTERS = {
    discount: (a, b) => (b.discountPercentage ?? 0) - (a.discountPercentage ?? 0),
    price_low_to_high: (a, b) => (a.discountedPrice ?? 0) - (b.discountedPrice ?? 0),
    price_high_to_low: (a, b) => (b.discountedPrice ?? 0) - (a.discountedPrice ?? 0),
    rating: (a, b) => (b.avgRating ?? 0) - (a.avgRating ?? 0),
    newest: (a, b) => String(b.createdAt ?? '').localeCompare(String(a.createdAt ?? '')),
};

export function sortRows(rows, sortBy) {
    const sorter = SORTERS[sortBy];
    return sorter ? [...rows].sort(sorter) : rows;
}

export { ACCEPTED_FORMS };
