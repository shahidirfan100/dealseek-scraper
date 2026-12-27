import { describe, expect, it } from 'vitest';

import {
    buildRequest,
    buildSearchRequest,
    fetchJson,
    InputError,
    marketFromHost,
    normalizeDeal,
    parseTarget,
    passesFilters,
    sortRows,
    toProxyOptions,
} from './dealseek.js';

const rawDeal = {
    asin: 'B07T5BN3P2',
    parent_asin: 'B07T5BN3P2',
    title: 'SKIN1004 Madagascar Centella Light Cleansing Oil 200ml',
    brand_name: 'SKIN1004',
    category: 'Beauty',
    subcategory: 'Skin Care',
    price: 69.77,
    list_price: 69.77,
    discounted_price: 22.47,
    discount_percentage: 67.79418088003439,
    stacking_discount_percentage: 50,
    price_drop_percentage: -2,
    promo_code: 'NOVSAVING10',
    codes: ['NOVSAVING10', 'EXTRA5'],
    coupon_value: '',
    coupons: [],
    has_promo_code: true,
    has_coupon: false,
    merchant_name: 'Amazon',
    merchant_id: 'A17E79C6D8DWNP',
    is_fba: true,
    avg_rating: 4.5,
    ratings_count: 1200,
    likes_count: 0,
    bought_past_month: 600,
    image: 'https://m.media-amazon.com/images/I/51cRUpeQnLL._AC_SL1500_.jpg',
    available_sizes: [],
    deal_hash: 'B07T5BN3P2-ABC-69.77-22.47',
    created_at: '2026-11-01T00:00:00Z',
    last_updated: '2026-11-21T09:06:47Z',
    expired_at: '2026-11-28T07:59:00Z',
};

const context = { market: 'SA', currency: 'SAR', marketplaceId: 'A17E79C6D8DWNP', siteHost: 'sa.dealseek.com' };

describe('parseTarget', () => {
    it('reads collection URLs and strips query strings', () => {
        expect(
            parseTarget(
                'https://sa.dealseek.com/collections/top_50?aisearch=true&collectionSlug=top_50&sort_by=recommended',
            ),
        ).toEqual({ kind: 'collection', slug: 'top_50', host: 'sa.dealseek.com' });
    });

    it('reads promo, brand, product, and feed pages', () => {
        expect(parseTarget('https://dealseek.com/promo-codes')).toEqual({
            kind: 'feed',
            feed: 'promo',
            host: 'dealseek.com',
        });
        expect(parseTarget('https://dealseek.com/brand/apple')).toEqual({
            kind: 'brand',
            name: 'apple',
            host: 'dealseek.com',
        });
        expect(parseTarget('https://dealseek.com/dp/B07T5BN3P2')).toEqual({
            kind: 'asin',
            asin: 'B07T5BN3P2',
            host: 'dealseek.com',
        });
        expect(parseTarget('dealseek.com/top')).toEqual({ kind: 'feed', feed: 'explore', host: 'dealseek.com' });
    });

    it('accepts bare ASINs and collection slugs', () => {
        expect(parseTarget('b07t5bn3p2')).toEqual({ kind: 'asin', asin: 'B07T5BN3P2' });
        expect(parseTarget('sa_hot50_beauty')).toEqual({ kind: 'collection', slug: 'sa_hot50_beauty' });
    });

    it('rejects foreign hosts and unreadable input', () => {
        expect(() => parseTarget('https://example.com/deals')).toThrow(InputError);
        expect(() => parseTarget('not a url at all')).toThrow(InputError);
        expect(() => parseTarget('https://dealseek.com/account')).toThrow(InputError);
    });
});

describe('requests', () => {
    it('uses the collection endpoint for collection slugs', () => {
        const url = buildRequest({ kind: 'collection', slug: 'top_50' }, { market: 'SA', sortBy: 'discount' });
        expect(url).toBe('https://api.dealseek.com/collections/carousel/top_50?page=1&limit=50');
    });

    it('passes filters the API understands without feedSource', () => {
        const brand = buildRequest({ kind: 'brand', name: 'apple' }, { market: 'US', sortBy: 'discount' });
        expect(brand).toContain('https://api.dealseek.com/deals');
        expect(brand).toContain('brandName=apple');
        expect(brand).toContain('sortBy=discount');
        expect(brand).toContain('limit=100');
        expect(brand).toContain('showCommissionAndCC=true');
        expect(brand).not.toContain('feedSource');

        const asin = buildRequest({ kind: 'asin', asin: 'B07T5BN3P2' }, { market: 'SA' });
        expect(asin).toContain('asins=B07T5BN3P2');

        const search = buildSearchRequest('airpods', { sortBy: 'recommended', page: 2 });
        expect(search).toContain('query=airpods');
        expect(search).toContain('semantic_search=true');
        expect(search).toContain('page=2');
        expect(search).toContain('limit=100');
        expect(search).not.toContain('feedSource');
    });

    it('maps market subdomains', () => {
        expect(marketFromHost('sa.dealseek.com')).toBe('SA');
        expect(marketFromHost('uk.dealseek.com')).toBe('UK');
        expect(marketFromHost('dealseek.com')).toBe('US');
        expect(marketFromHost('www.dealseek.com')).toBe('US');
    });

    it('parses proxy URLs for the request client', () => {
        expect(toProxyOptions()).toBeUndefined();
        expect(toProxyOptions('http://user:p%40ss@proxy.example:8000')).toEqual({
            server: 'http://proxy.example:8000',
            username: 'user',
            password: 'p@ss',
        });
    });
});

describe('normalizeDeal', () => {
    const row = normalizeDeal(rawDeal, context);

    it('maps money, codes, and identity', () => {
        expect(row).toMatchObject({
            dealId: 'B07T5BN3P2-ABC-69.77-22.47',
            asin: 'B07T5BN3P2',
            discountedPrice: 22.47,
            listPrice: 69.77,
            discountPercentage: 67.79,
            currency: 'SAR',
            promoCode: 'NOVSAVING10',
            hasPromoCode: true,
            dealUrl: 'https://sa.dealseek.com/dp/B07T5BN3P2',
            amazonUrl: 'https://www.amazon.sa/dp/B07T5BN3P2',
        });
    });

    it('drops empty and negative values instead of shipping placeholders', () => {
        expect(row).not.toHaveProperty('couponValue');
        expect(row).not.toHaveProperty('priceDropPercentage');
        expect(row).not.toHaveProperty('availableSizes');
        expect(row.subcategory).toBe('Skin Care');
    });

    it('drops deals without an ASIN', () => {
        expect(normalizeDeal({ title: 'no id' }, context)).toBeUndefined();
    });
});

describe('fetchJson', () => {
    const response = (status, body, headers = {}) => ({
        status,
        ok: status >= 200 && status < 300,
        headers: { get: (name) => headers[name] },
        json: async () => body,
        text: async () => JSON.stringify(body),
    });

    it('retries a transient 5xx and then returns deals', async () => {
        let calls = 0;
        const client = {
            fetch: async () => {
                calls++;
                return calls === 1
                    ? response(503, {})
                    : response(200, { deals: [{ asin: 'B000000001' }], currency: 'SAR' });
            },
        };

        const result = await fetchJson(client, 'https://example.test', { market: 'SA' });
        expect(calls).toBe(2);
        expect(result.deals[0].asin).toBe('B000000001');
    });

    it('honors Retry-After on 429 and recovers', async () => {
        let calls = 0;
        const client = {
            fetch: async () => {
                calls++;
                return calls === 1
                    ? response(429, {}, { 'retry-after': '0' })
                    : response(200, { data: [{ asin: 'B000000002' }], currency: 'SAR' });
            },
        };

        const result = await fetchJson(client, 'https://example.test', { market: 'SA' });
        expect(calls).toBe(2);
        expect(result.deals[0].asin).toBe('B000000002');
    });

    it('sends marketplace plus matching site referer', async () => {
        let seen;
        const client = {
            fetch: async (_url, options) => {
                seen = options;
                return response(200, { deals: [{ asin: 'B000000003' }], currency: 'SAR' });
            },
        };

        await fetchJson(client, 'https://example.test', { market: 'SA', siteHost: 'sa.dealseek.com' });
        expect(seen.headers).toEqual({
            'x-marketplace': 'SA',
            referer: 'https://sa.dealseek.com/',
        });
    });

    it('maps the bare US host to the us referer', async () => {
        let seen;
        const client = {
            fetch: async (_url, options) => {
                seen = options;
                return response(200, { deals: [{ asin: 'B000000007' }], currency: 'USD' });
            },
        };

        await fetchJson(client, 'https://example.test', { market: 'US', siteHost: 'dealseek.com' });
        expect(seen.headers.referer).toBe('https://us.dealseek.com/');
    });

    it('does not retry permanent 4xx responses', async () => {
        let calls = 0;
        const client = {
            fetch: async () => {
                calls++;
                return response(403, { error: 'blocked' }, {});
            },
        };

        await expect(fetchJson(client, 'https://example.test', { market: 'SA' })).rejects.toThrow(/HTTP 403/);
        expect(calls).toBe(1);
    });

    it('reports a Cloudflare 403 challenge clearly', async () => {
        const client = {
            fetch: async () => ({ status: 403, ok: false, text: async () => '<title>Just a moment...</title>' }),
        };

        await expect(fetchJson(client, 'https://example.test', { market: 'SA', attempts: 1 })).rejects.toThrow(
            /HTTP 403 \(Cloudflare challenge\)/,
        );
    });

    it('retries a network error with a fresh client', async () => {
        let calls = 0;
        let rotations = 0;
        const client = {
            fetch: async () => {
                calls++;
                if (calls === 1) throw new Error('net::ERR_CONNECTION_RESET');
                return response(200, { deals: [{ asin: 'B000000006' }], currency: 'SAR' });
            },
            rotate: async () => {
                rotations++;
            },
        };

        const result = await fetchJson(client, 'https://example.test', { market: 'SA' });
        expect(calls).toBe(2);
        expect(rotations).toBe(1);
        expect(result.deals[0].asin).toBe('B000000006');
    });

    it('retries a Cloudflare block page with a fresh client and recovers', async () => {
        let calls = 0;
        let rotations = 0;
        const client = {
            fetch: async () => {
                calls++;
                return calls === 1
                    ? {
                          status: 403,
                          ok: false,
                          headers: { get: (name) => (name === 'retry-after' ? '0' : 'text/html') },
                          text: async () => '<title>Attention Required! | Cloudflare</title>',
                      }
                    : response(200, { deals: [{ asin: 'B000000005' }], currency: 'SAR' });
            },
            rotate: async () => {
                rotations++;
            },
        };

        const result = await fetchJson(client, 'https://example.test', { market: 'SA' });
        expect(calls).toBe(2);
        expect(rotations).toBe(1);
        expect(result.deals[0].asin).toBe('B000000005');
    });

    it('retries a 200 HTML challenge with a fresh client and recovers', async () => {
        let calls = 0;
        let rotations = 0;
        const client = {
            fetch: async () => {
                calls++;
                return calls === 1
                    ? {
                          status: 200,
                          ok: true,
                          headers: { get: (name) => (name === 'retry-after' ? '0' : 'text/html') },
                          text: async () => '<title>Just a moment...</title>',
                      }
                    : response(200, { deals: [{ asin: 'B000000004' }], currency: 'SAR' });
            },
            rotate: async () => {
                rotations++;
            },
        };

        const result = await fetchJson(client, 'https://example.test', { market: 'SA' });
        expect(calls).toBe(2);
        expect(rotations).toBe(1);
        expect(result.deals[0].asin).toBe('B000000004');
    });

    it('fails cleanly on invalid JSON or a missing deal list', async () => {
        const invalid = {
            fetch: async () => ({
                status: 200,
                ok: true,
                headers: { get: () => 'application/json' },
                text: async () => 'not json',
            }),
        };
        const unexpected = {
            fetch: async () => response(200, { status: 'ok' }),
        };

        await expect(fetchJson(invalid, 'https://example.test', { market: 'SA' })).rejects.toThrow(/invalid JSON/);
        await expect(fetchJson(unexpected, 'https://example.test', { market: 'SA' })).rejects.toThrow(
            /Unexpected response shape/,
        );
    });

    it('stops on an unsupported market with the list of valid ones', async () => {
        const client = {
            fetch: async () => ({
                status: 400,
                ok: false,
                text: async () => '{"error":"X-Marketplace must name a supported marketplace"}',
            }),
        };

        await expect(fetchJson(client, 'https://example.test', { market: 'AE' })).rejects.toThrow(/not supported/);
    });
});

describe('filters and sorting', () => {
    const row = { hasPromoCode: true, hasCoupon: false, discountPercentage: 60 };
    const filters = { onlyPromoCodes: false, onlyCoupons: false, minDiscountPercent: 0 };

    it('applies promo, coupon, and discount filters', () => {
        expect(passesFilters(row, filters)).toBe(true);
        expect(passesFilters(row, { ...filters, onlyCoupons: true })).toBe(false);
        expect(passesFilters(row, { ...filters, minDiscountPercent: 70 })).toBe(false);
    });

    it('sorts by discount and price', () => {
        const rows = [
            { discountPercentage: 10, discountedPrice: 90 },
            { discountPercentage: 70, discountedPrice: 20 },
        ];
        expect(sortRows(rows, 'discount')[0].discountedPrice).toBe(20);
        expect(sortRows(rows, 'price_low_to_high')[0].discountedPrice).toBe(20);
        expect(sortRows(rows, 'recommended')).toBe(rows);
    });
});
