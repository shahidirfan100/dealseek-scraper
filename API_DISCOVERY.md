# DealSeek API discovery

Recorded 2026-11-21 against `https://sa.dealseek.com/collections/top_50?aisearch=true&collectionSlug=top_50&sort_by=recommended`.

## Target

The listing page is a Next.js app. The product grid is rendered on the client after hydration, so the server HTML carries only JSON-LD for the first 10 products and an empty grid container. Scraping the HTML would give 10 of 50 rows and none of the deal mechanics (promo codes, coupons, price drop flags).

## Selected API

```
GET https://newestdealflow.dealseek.com/collections/carousel/{collectionSlug}?page=1&limit=50
GET https://newestdealflow.dealseek.com/deals?page=1&limit=100&feedSource=explore&sortBy={sort}
GET https://newestdealflow.dealseek.com/deals?page=1&limit=100&feedSource=search&semantic_search=true&query={query}
GET https://newestdealflow.dealseek.com/deals?page=1&limit=100&brandName={brand}&feedSource=explore
GET https://newestdealflow.dealseek.com/deals?page=1&limit=100&asins={asin}&feedSource=explore
```

Required header: `x-marketplace: <code>`. Without it the API answers for the United States. An unsupported code returns HTTP 400 `X-Marketplace must name a supported marketplace`.

Accepted codes and currencies, verified by response:

| Code | Currency | Marketplace id |
|---|---|---|
| US | USD | ATVPDKIKX0DER |
| CA | CAD | A2EUQ1WTGCTBG2 |
| UK | GBP | A1F83G8C2ARO7P |
| DE | EUR | A1PA6795UKMFR9 |
| FR | EUR | A13V1IB3VIYZZH |
| IT | EUR | APJ6JRA9NG5V4 |
| ES | EUR | A1RKKUPIHCS9HS |
| SA | SAR | A17E79C6D8DWNP |
| AU | AUD | A39IBJ37TRP1C6 |
| SG | SGD | A19VAU5U5O7RUS |

No cookies, tokens, or signature are needed. Proxies are optional.

## Request contract

- `page` is 1-based.
- `limit` caps at 100; the API default is 24. Values above 100 are silently reduced.
- `sortBy` values that change the order: `discount`, `price_low_to_high`, `price_high_to_low`, `newest`, `rating`, `recommended`.
- `category` filters by exact Amazon category name (`Electronics`, `Beauty`, `Home & Kitchen`). Verified: every returned row carried the requested category.
- `query` only searches when paired with `semantic_search=true&feedSource=search`. Without them it is ignored.
- `percentOff`, `hasPromoCode`, `hasCoupon`, `hasLightningDeal`, `hasPriceDrop`, `hasBrandDeal`, `minRating`, `minRatingsCount` are accepted but ignored by the API. Promo, coupon, and discount filtering therefore runs on our side.
- `brandName` filters a brand (case-insensitive). `brand`, `brands`, `brand_names`, `merchant`, `asin` are ignored. `asins` (plural) is the working ASIN filter.
- Collection responses carry `has_next`; `/deals` responses do not, so pagination stops on an empty page or a short page.

## Response shape

Collection: `{ deals: [...], page, limit, has_next, ig_word, currency, marketplace_id }`

`/deals`: `{ data: [...], currency, marketplace_id }`

Each deal object has 63 fields. The ones we map:

`asin, parent_asin, title, brand_name, category, subcategory, price, discounted_price, list_price, discount_percentage, stacking_discount_percentage, price_drop_percentage, list_price_savings_percentage, promo_code, codes[], coupon_value, has_promo_code, has_coupon, has_lightning_deal, has_price_drop, has_brand_deal, discounts[], merchant_name, merchant_id, is_fba, is_amazon_choice, avg_rating, ratings_count, likes_count, bought_past_month, image, color, size, available_sizes[], deal_hash, created_at, last_updated, expired_at`

Two sentinels exist in the payload and are dropped instead of shipped:

- `expired_at: "1970-01-01T00:00:00"` means no expiry.
- `price_drop_percentage: -2` means no price drop.

## Pagination

- Collection: single page, 50 rows maximum, `has_next: false` in every collection tested (`top_50` 50 rows, `sa_tech` 49 rows).
- Feed and search: `page` increments until an empty page, a page shorter than `limit`, or `has_next: false`.
- `maxItems` and `maxPages` cap the loop.

## Field mapping

| Dataset field | Source |
|---|---|
| `dealId` | `deal_hash` |
| `asin` / `parentAsin` | `asin` / `parent_asin` |
| `price` / `discountedPrice` / `listPrice` | `price` / `discounted_price` / `list_price` |
| `discountPercentage` / `stackingDiscountPercentage` | `discount_percentage` / `stacking_discount_percentage` |
| `promoCode` / `promoCodes` | `promo_code`, `codes[]` |
| `couponValue` / `hasCoupon` | `coupon_value` / `has_coupon` |
| `amazonUrl` | built from the marketplace code (`SA` to `www.amazon.sa`) |
| `dealUrl` | built from the start URL host (`sa.dealseek.com/dp/{asin}`) |
| `currency` / `marketplaceId` | response-level `currency` / `marketplace_id` |

## Rejected candidates

| Candidate | Why rejected |
|---|---|
| `https://api.dealseek.com/deals` | Global feed with no market header support; returned US-priced rows (14.68 USD) for a request from the SA site. |
| `POST https://sa.dealseek.com/api/sesame/deals` | gzip-js request body and a `{"status":"Ok"}` acknowledgement only; no deal rows in the response. |
| `GET https://sa.dealseek.com/collections/{slug}` HTML | Client-rendered grid; JSON-LD carries 10 of 50 rows and no promo or coupon fields. |
| `GET https://newestdealflow.dealseek.com/collections/{slug}` | Route does not exist (404). |
| `GET https://newestdealflow.dealseek.com/deals/{asin}` | 404. ASIN lookups go through `asins=`. |

## Failure log

| Observation | Resolution |
|---|---|
| `x-marketplace: AE` and `GB` returned 400 | Probed 23 codes; 10 are supported. Enum restricted to those 10. |
| `limit=200` returned 24 rows | Treat 100 as the maximum page size and paginate. |
| `query=airpods` alone returned unrelated rows | Added `semantic_search=true&feedSource=search`. |
| `asin=`, `brand=`, `brand_name=` returned the generic feed | Switched to `asins=` and `brandName=`. |
| Search for `airpods` on SA returned 4 rows over two pages | Real pool size; pagination stops on a short page instead of erroring. |
