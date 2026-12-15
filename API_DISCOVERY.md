# DealSeek API discovery

Recorded 2026-11-21 against `https://sa.dealseek.com/collections/top_50?aisearch=true&collectionSlug=top_50&sort_by=recommended`.

## Target

The listing page is a Next.js app. The product grid renders on the client after hydration, so the server HTML carries only JSON-LD for the first 10 products and an empty grid container. Scraping the HTML would give 10 of 50 rows and none of the deal mechanics (promo codes, coupons, price drop flags).

## Selected API (primary)

Base: `https://newestdealflow.dealseek.com`. Required header: `x-marketplace: <code>`.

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

No cookies, tokens, or signature are needed. HTTP/2 is on by default and was not disabled. No session bootstrap is required. A direct cold request from a local network returned HTTP 200 with the same payload as the browser on 2026-12-15. Cloud runs need the Apify Residential proxy because DealSeek may reject datacenter and cloud IPs, so `proxyConfiguration` defaults to `useApifyProxy: true` with `apifyProxyGroups: ["RESIDENTIAL"]`. The request client is `impit` with browser profile `chrome` and the `x-marketplace` header.

## Request contract (method, URL, params, headers, auth)

- Method: GET. No auth, no cookies.
- Required header: `x-marketplace`. Optional: `accept: application/json`.
- `page` is 1-based.
- `limit` caps at 100; the API default is 24. Values above 100 are silently reduced.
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

- Collection: single page, 50 rows maximum, `has_next: false` in every collection tested (`top_50` 50 rows, `sa_tech` 49 rows).
- Feed and search: `page` increments until an empty page, a page shorter than `limit`, or `has_next: false`.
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
