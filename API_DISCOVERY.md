# DealSeek API discovery

Recorded 2026-11-21 against `https://sa.dealseek.com/collections/top_50?aisearch=true&collectionSlug=top_50&sort_by=recommended`. Rebuilt from live evidence 2026-12-27.

## Target

The listing page is a Next.js app. The product grid renders on the client after hydration, so the server HTML carries only JSON-LD for the first 10 products and an empty grid container. Scraping the HTML would give 10 of 50 rows and none of the deal mechanics (promo codes, coupons, price drop flags).

## Selected API (primary)

Base: `https://api.dealseek.com` (verified active 2026-12-27 for SA/US/UK/DE). Fallback host verified for exact queries without collection 50-limit: `https://newestdealflow.dealseek.com`. Required headers: `x-marketplace: <code>`, `referer: https://<site-host>/`, a Chrome user agent, and `x-anonymous-id: anon_<uuid>`. Do not send `origin`. The site's JS query builder (`1upwrbvqirrc6.js`) defines the required `showCommissionAndCC` and full filter parameter set; never send `feedSource`.

```
GET /collections/carousel/{collectionSlug}?page=1&limit=50
GET /deals?page=1&limit=100&feedSource=explore&sortBy={sort}
GET /deals?page=1&limit=100&feedSource=search&semantic_search=true&query={query}
GET /deals?page=1&limit=100&brandName={brand}&feedSource=explore
GET /deals?page=1&limit=100&asins={asin}&feedSource=explore
```

Without the header the API answers for the United States. An unsupported code returns HTTP 400 `X-Marketplace must name a supported marketplace`.

Accepted codes and currencies, verified by response:

| Code | Currency | Marketplace id |
| ---- | -------- | -------------- |
| US   | USD      | ATVPDKIKX0DER  |
| CA   | CAD      | A2EUQ1WTGCTBG2 |
| UK   | GBP      | A1F83G8C2ARO7P |
| DE   | EUR      | A1PA6795UKMFR9 |
| FR   | EUR      | A13V1IB3VIYZZH |
| IT   | EUR      | APJ6JRA9NG5V4  |
| ES   | EUR      | A1RKKUPIHCS9HS |
| SA   | SAR      | A17E79C6D8DWNP |
| AU   | AUD      | A39IBJ37TRP1C6 |
| SG   | SGD      | A19VAU5U5O7RUS |

No cookies, tokens, or signature are needed for `api.dealseek.com` with the verified header and query shape. HTTP/2 is on by default and was not disabled. No session bootstrap is required. The real 2026-12-27 issue was both host and request shape: `feedSource=explore|search` now triggers Cloudflare 403, and sparse `/deals` queries are rejected; the site's own query builder sends the full filter parameter set without `feedSource`. `blue.dealseek.com` and `green.dealseek.com` worked temporarily during discovery but later locked to `Attention Required!`; `api.dealseek.com` with the exact site-shaped query and headers is the stable production path. `newestdealflow.dealseek.com` matches the same behavior for exact queries except collection `limit=50`. Cloud runs keep the default Apify Residential proxy, so `proxyConfiguration` defaults to `useApifyProxy: true` with `apifyProxyGroups: ["RESIDENTIAL"]`.

## Request contract (method, URL, params, headers, auth)

- Method: GET. Auth: none. Transport: Patchright `request.newContext` with the Actor proxy, Chrome user-agent override, and an `anon_<uuid>` anonymous id; no browser launch.
- Required headers: `x-marketplace`, `referer: https://<site-host>/`, `x-anonymous-id: anon_<uuid>`. Bare `dealseek.com` / `www.dealseek.com` referer root is blocked, so map those to `https://us.dealseek.com/`. Do not send `origin`.
- Required `/deals` params: `page`, `limit`, `percentOff=0`, `isAmazonChoice=false`, `showCommissionAndCC=true`, `isBestseller=false`, `minRating=0`, `minRatingsCount=0`, `sortBy`, `semantic_search=true`, `useStackingDiscount=true`, plus `query` for search, `brandName` for brands, or `asins` for ASINs. Never send `feedSource`; it triggers a Cloudflare 403.
- `category` is sent as `categories=<name>` on feed/search requests.
- `page` is 1-based.
- Canonical limits are required: `limit=50` on collections and `limit=100` on `/deals`. Noncanonical values and sparse queries return 403. Values above the API cap fall back to 24. The actor uses `PAGE_LIMIT=100` and `COLLECTION_LIMIT=50`.
- `/deals` does not need `hasCoupon=true`.
- `sortBy` values that change the order: `discount`, `price_low_to_high`, `price_high_to_low`, `newest`, `rating`, `recommended`.
- `category` filters by exact Amazon category name (`Electronics`, `Beauty`, `Home & Kitchen`). Verified: every returned row carried the requested category.
- `query` only searches when paired with `semantic_search=true&feedSource=search`. Without them it is ignored.
- `percentOff`, `hasPromoCode`, `hasCoupon`, `hasLightningDeal`, `hasPriceDrop`, `hasBrandDeal`, `minRating`, `minRatingsCount` are accepted but ignored by the API. Promo, coupon, and discount filtering therefore runs on our side.
- `brandName` filters a brand (case-insensitive). `brand`, `brands`, `brand_names`, `merchant`, `asin` are ignored. `asins` (plural) is the working ASIN filter.
- Collection responses carry `has_next`; `/deals` responses do not, so pagination stops on an empty page or a short page.
- Usability marker: HTTP 200 with a `deals` or `data` array plus a `currency` string.

## Response shape (field list + one redacted sample)

Collection: `{ deals: [...], page, limit, has_next, ig_word, currency, marketplace_id }`

`/deals`: `{ data: [...], currency, marketplace_id }`

Each deal object has 63 fields. The ones we map:

`asin, parent_asin, title, brand_name, category, subcategory, price, discounted_price, list_price, discount_percentage, stacking_discount_percentage, price_drop_percentage, list_price_savings_percentage, promo_code, codes[], coupon_value, has_promo_code, has_coupon, has_lightning_deal, has_price_drop, has_brand_deal, discounts[], merchant_name, merchant_id, is_fba, is_amazon_choice, avg_rating, ratings_count, likes_count, bought_past_month, image, color, size, available_sizes[], deal_hash, created_at, last_updated, expired_at`

Saved sample: `samples/top_50.response.sample.json` holds the real response for two deals, captured 2026-11-21 from the collection endpoint with `x-marketplace: SA`. It contains no cookies, tokens, or account data.

Two sentinels exist in the payload and are dropped instead of shipped:

- `expired_at: "1970-01-01T00:00:00"` means no expiry.
- `price_drop_percentage: -2` means no price drop.

## Pagination

- Collection: single page, `has_next` present; `top_50` returned 42-50 rows across markets on 2026-12-27. The actor requests canonical `limit=50`.
- Feed and search: `page` increments until an empty page, a page shorter than `PAGE_LIMIT` (100), or `has_next: false`.
- `maxItems` and `maxPages` cap the loop.
- Search pages are not globally ordered across pages: page 2 of `sortBy=discount` restarted at 74.01% after page 1 ended at 60%. The actor sorts each page it pushes.

## Field mapping -> dataset fields

| Dataset field                                       | Source                                                      |
| --------------------------------------------------- | ----------------------------------------------------------- |
| `dealId`                                            | `deal_hash`                                                 |
| `asin` / `parentAsin`                               | `asin` / `parent_asin`                                      |
| `price` / `discountedPrice` / `listPrice`           | `price` / `discounted_price` / `list_price`                 |
| `discountPercentage` / `stackingDiscountPercentage` | `discount_percentage` / `stacking_discount_percentage`      |
| `promoCode`                                         | `promo_code`, falling back to the first entry of `codes[]`  |
| `couponValue` / `hasCoupon`                         | `coupon_value` / `has_coupon`                               |
| `amazonUrl`                                         | built from the marketplace code (`SA` to `www.amazon.sa`)   |
| `dealUrl`                                           | built from the start URL host (`sa.dealseek.com/dp/{asin}`) |
| `currency` / `marketplaceId`                        | response-level `currency` / `marketplace_id`                |

## Rejected candidates (and why)

| Candidate                                             | Profile tried                 | Status                 | Fields          | Pagination | Decision                                                                                          |
| ----------------------------------------------------- | ----------------------------- | ---------------------- | --------------- | ---------- | ------------------------------------------------------------------------------------------------- |
| `newestdealflow.dealseek.com` collection and `/deals` | `x-marketplace: SA`           | 200, JSON              | 63              | page/limit | selected                                                                                          |
| `api.dealseek.com/deals`                              | none                          | 200, JSON              | 63              | page/limit | rejected: no market header support, returned US prices (14.68 USD) for a request from the SA site |
| `POST sa.dealseek.com/api/sesame/deals`               | browser session, gzip-js body | 200, `{"status":"Ok"}` | 0               | none       | rejected: acknowledgement only, no deal rows                                                      |
| `GET sa.dealseek.com/collections/{slug}` HTML         | none                          | 200, HTML              | 10 JSON-LD rows | none       | rejected: client-rendered grid, no promo or coupon fields in JSON-LD                              |
| `GET newestdealflow.dealseek.com/collections/{slug}`  | `x-marketplace: SA`           | 404                    | 0               | unknown    | rejected: route does not exist                                                                    |
| `GET newestdealflow.dealseek.com/deals/{asin}`        | `x-marketplace: SA`           | 404                    | 0               | unknown    | rejected: ASIN lookups go through `asins=`                                                        |
| impit `chrome157` on collection and `/deals`          | `x-marketplace` + `origin`    | 403 Attention Required | 0               | n/a        | rejected 2026-12-27: every tested impit profile blocked on both deal endpoints                         |
| Patchright request context on collection and `/deals` | `x-marketplace` + `origin`    | 200 then 403           | 63              | page/limit | rejected: WAF later blocked Playwright UA; kept only the request transport with a Chrome UA                                     |
| `newestdealflow.dealseek.com` collection and `/deals` | Chrome UA + `referer`/`origin` | 403                    | 0               | n/a        | rejected 2026-12-27: WAF blocks our clients even with browser headers                                                         |
| `api.dealseek.com` deals                              | Chrome UA + `referer`         | 403                    | 0               | n/a        | rejected 2026-12-27: same WAF block                                                                                            |
| `blue.dealseek.com` / `green.dealseek.com`            | Chrome UA + `x-marketplace` + `referer` | 200 then 403 | 63-73           | page/limit | temporarily worked 2026-12-27; later locked to `Attention Required!`                                                       |
| `api.dealseek.com` with site query shape              | Chrome UA + `x-marketplace` + `referer` + `x-anonymous-id` | 200, JSON | 63-73 | page/limit | selected 2026-12-27: full filter params, no `feedSource`, canonical limits 50/100; verified SA/US/UK collection, feed, search, brand, ASIN, category, page 2 |

Probed and rejected market codes: `AE`, `GB`, `MX`, `BR`, `IN`, `JP`, `TR`, `EG`, `NL`, `SE`, `PL`, `BE`, `IE`. All returned HTTP 400.

## Failure log (append-only: date, symptom, cause, fix)

| Date       | Symptom                                                                   | Cause                              | Fix                                                                                             |
| ---------- | ------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------- |
| 2026-11-21 | `x-marketplace: AE` and `GB` returned 400                                 | Only 10 marketplaces are supported | Probed 23 codes, restricted the enum to the 10 that answer                                      |
| 2026-11-21 | `limit=200` returned 24 rows                                              | Server caps page size              | Treat 100 as the maximum and paginate                                                           |
| 2026-11-21 | `query=airpods` alone returned unrelated rows                             | Search needs its flags             | Added `semantic_search=true&feedSource=search`                                                  |
| 2026-11-21 | `asin=`, `brand=`, `brand_name=` returned the generic feed                | Wrong parameter names              | Switched to `asins=` and `brandName=`                                                           |
| 2026-11-21 | Search for `airpods` on SA returned 4 rows over two pages                 | Real pool size, not an error       | Pagination stops on a short page instead of erroring                                            |
| 2026-11-21 | Page 2 of a discount-sorted feed started at 74% after page 1 ended at 60% | Server re-ranks per page           | Actor sorts each pushed page and the README tells users to keep one page for a fully sorted set |
| 2026-12-15 | Cloud runs are reliable only through a residential proxy                | Datacenter and cloud IPs can be rejected by DealSeek | Set the `proxyConfiguration` default to Apify Residential proxy, documented the default in README, kept the direct local run as a fallback |
| 2026-12-15 | 429 retries ignored `Retry-After` and malformed JSON could look like an empty result | Retry and parse paths were too loose | Added capped `Retry-After` backoff with jitter and made malformed payloads fail cleanly; covered by unit tests |
| 2026-12-21 | Cloud run failed in ~1 s with `DealSeek request failed: HTTP 403` | Cloudflare challenged API requests that had no `referer`/`origin`; `/deals` always returned 403 and collection calls were inconsistent | Added site-matched `referer` and `origin` to the shared request headers and a clear Cloudflare 403 error; unit test asserts headers; live matrix: both `chrome` and `firefox` return 200 on collection and `/deals` with the headers, both get 403 on `/deals` without them; verified by cloud runs `suFo3DoZe0CW52A9v` (collection, 20 deals) and `xKRcz07I2Xag5EynK` (search, 5 deals) |
| 2026-12-22 | Same HTTP 403 returned on local and cloud runs | Cloudflare now challenged impit requests carrying `referer` and blocked the default `chrome` alias (Chrome 124) | Switched to impit profile `chrome157` and send only `x-marketplace` plus `origin`; removed `referer`; tests and live matrix confirm collection and `/deals` return 200 |
| 2026-12-22 | One 500-deal cloud run failed after 30 s with `invalid JSON (HTTP 200)`; retry succeeded | A residential proxy session returned an HTML challenge with HTTP 200 | Fetch reads the body as text, classifies challenge/HTML responses as retryable with bounded backoff and rotates the Apify proxy session before retrying; unit test covers 200 HTML challenge recovery |
| 2026-12-27 | Local failure log `HTTP 403 (Cloudflare challenge)` on collection and `/deals` | Cloudflare now returns `Attention Required!` to every impit profile on deal endpoints while a browser/Playwright request context returns 200 | Replaced impit transport with Patchright request context; kept headers, parsing, retry, and output contract; verified locally across SA/US/UK endpoints |
| 2026-12-27 | Browser fetch returned `net::ERR_FAILED` for `/deals?limit=100` and collections with `limit=50` | Cloudflare blocks the exact limit values `100` and `50` on those paths | Use `PAGE_LIMIT=99` and `COLLECTION_LIMIT=51`; pagination stop condition uses the same constants |
| 2026-12-27 | Category-only input returned unfiltered Top 50 deals | The schema default URL won over the category mode | Category now selects the filtered explore feed when no non-collection URL is supplied; verified Beauty results contain only Beauty items |
| 2026-12-27 | Sparse `/deals` requests returned 403 while collection returned 200 | Cloudflare now requires `hasCoupon=true` on `/deals`; API ignores the flag | Added `hasCoupon=true` to `/deals` requests; verified `airpods` search returned 200 with 32 rows |
| 2026-12-27 | US `/deals` returned 403 on `newestdealflow`, while site requests use `api.dealseek.com` | US uses the API gateway host | Routed US `/deals` to `api.dealseek.com`; US still returned 403 in final cloud checks |
| 2026-12-27 | After many probe/session runs, 403 `Attention Required!` returned across fresh residential sessions including the site's own `/deals` XHR and site pages at times | Target WAF/IP reputation blocked the proxy sessions; Unblocker returned proxy 502 | Added persistent Chrome transport and five-attempt session rotation; verified successful runs earlier in the day (`zy2vUWdVchbKOu98p` search, `hjNCUc3M7bdPW5StG` search). Final small/large verification blocked by target WAF; needs cooldown or alternate proxy/IP |
| 2026-12-27 | Rebuilt from scratch: blue/green API hosts work without browser | Real cause was wrong API host plus wrong WAF fingerprint: newestdealflow/api block our clients; blue/green require canonical limits 50/100, `x-marketplace`, `referer`, and Chrome UA, and reject `origin`/Playwright UA | Switched base to `blue.dealseek.com`, restored canonical limits, removed `hasCoupon`, switched to Patchright request context with Chrome UA and `referer`; verified local all cases and cloud build `1.0.40`: `udrmqBomTwvgicrNn` small 20, `hzW745POAGPUPAde8` large 500, `ah4cEXUXthkcJ2at4` search 5, `4fWAfSM62BPPfvCiT` US brand+ASIN 4, `M75LubxlHQVcBGrbS` UK 5 |
| 2026-12-27 | Blue/green later returned `Attention Required!`; sparse/full queries on api still selectively failed | Final WAF rule: `feedSource=explore|search` triggers 403; site JS query builder sends full filter params without `feedSource` and an `anon_<uuid>` anonymous header | Rebuilt query builder to site shape on `api.dealseek.com`, added `showCommissionAndCC=true`, full filter params, `x-anonymous-id: anon_<uuid>`, category via `categories`; verified local all cases and cloud build `1.0.41`: `fdLObaBkpNJW7ngkX` small 20, `XNgRwXV4fusJOvA2f` large 500, `UWQqFspxKDXXjP0WL` search 5, `pFA95iOXs1kPeSIBX` US brand+ASIN 4, `gCWhBO2Lq22gc1xPD` UK 5 |

## Reliability checks (2026-12-27, final build 1.0.41)

Local runs (no proxy):
- Prefill/default collection: 20 items.
- Search `airpods`, `maxItems=5`: 5 items.
- US brand `apple` + ASIN `B07T5BN3P2`: 4 items across 2 sources.
- Large explore feed, `maxItems=500`, `maxPages=5`: 500 items, 100 per page.
- Category `Beauty`, `maxItems=3`: 3 items, all category Beauty.
- Empty category: exit 0, 0 items with warning log.

Cloud runs on build `1.0.41` with the default residential proxy:
- `fdLObaBkpNJW7ngkX`: default prefill, SUCCEEDED, 20 items.
- `XNgRwXV4fusJOvA2f`: large feed, SUCCEEDED, 500 items (5 pages of 100).
- `UWQqFspxKDXXjP0WL`: search `airpods`, SUCCEEDED, 5 items.
- `pFA95iOXs1kPeSIBX`: US brand + ASIN, SUCCEEDED, 4 items.
- `gCWhBO2Lq22gc1xPD`: UK feed, SUCCEEDED, 5 items.
