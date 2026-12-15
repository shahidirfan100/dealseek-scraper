DealSeek Scraper collects product deals and promo codes from a DealSeek collection URL. Results include list prices, discounted prices, coupon details, and source links when available.

It reads the same live feed the DealSeek website shows, across ten Amazon marketplaces, so you can collect the Top 50 collection in Saudi Arabia, a beauty collection in Germany, a brand page in the United States, or keyword results for any product. You do not need a login. Apify Residential proxy is enabled by default because DealSeek may reject datacenter and cloud IPs.

Typical uses: price monitoring feeds, deal newsletters, affiliate catalogs, and market research on discount depth by category.

## Why use DealSeek Scraper?

- Every row comes from the feed the site serves now, with the current price and the current promo code.
- Ten marketplaces in one actor: SA, US, UK, DE, FR, IT, ES, CA, AU, and SG. Each run carries the local currency and the matching Amazon storefront link.
- Promo codes and coupons on the same row, separated, so you can filter typed codes from clip-at-checkout coupons.
- Filters that match what DealSeek actually stores: promo code, coupon, and a minimum discount percentage.
- Collections, brand pages, product pages, and keyword search from a single input field.
- DealSeek's own deal identity removes duplicates, so overlapping URLs never produce double rows.

## What data can you extract?

| Group              | Fields                                                                                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Identity           | `dealId`, `asin`, `parentAsin`, `title`                                                                                                                      |
| Brand and taxonomy | `brandName`, `category`, `subcategory`, `color`, `size`, `availableSizes`                                                                                    |
| Money              | `price`, `discountedPrice`, `listPrice`, `discountPercentage`, `stackingDiscountPercentage`, `priceDropPercentage`, `listPriceSavingsPercentage`, `currency` |
| Codes              | `promoCode`, `couponValue`, `hasPromoCode`, `hasCoupon`, `discountTypes`                                                                                     |
| Deal flags         | `hasLightningDeal`, `hasPriceDrop`, `hasBrandDeal`, `isAmazonChoice`, `isFba`                                                                                |
| Merchant           | `merchantName`, `merchantId`                                                                                                                                 |
| Social proof       | `avgRating`, `ratingsCount`, `likesCount`, `boughtPastMonth`                                                                                                 |
| Links              | `dealUrl`, `amazonUrl`                                                                                                                                       |
| Market             | `market`, `marketplaceId`                                                                                                                                    |
| Dates              | `createdAt`, `lastUpdated`, `expiredAt`                                                                                                                      |
| Media              | `image`                                                                                                                                                      |

The actor leaves out fields that have no value for a deal instead of padding the row with empty strings.

## How to use DealSeek Scraper

1. Open the actor and paste one or more DealSeek URLs, or type a search query.
2. Pick a market, or let the URL decide it.
3. Set a discount floor or limit the run to promo codes or coupons.
4. Set how many deals you want and run the actor.
5. Download the dataset as JSON, CSV, or Excel, or read it through the Apify API.

Accepted URL forms: a collection page, a promo codes page, a brand page, a product page, a bare ASIN such as `B07T5BN3P2`, or a collection slug such as `sa_hot50_beauty`.

### Input parameters

| Field                | Type    | Required | Default                                          | Description                                                                                                            |
| -------------------- | ------- | -------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `startUrls`          | Array   | No       | `["https://sa.dealseek.com/collections/top_50"]` | DealSeek collection, promo codes, brand, or product URLs. Defaults to the Top 50 collection in Saudi Arabia.           |
| `query`              | String  | No       | -                                                | Keyword or ASIN search across live deals. When set, it replaces `startUrls` for that run.                              |
| `category`           | String  | No       | -                                                | Amazon category name, for example `Beauty` or `Electronics`. Applies to feed, brand, and search runs.                  |
| `market`             | String  | No       | `SA`                                             | One of `SA`, `US`, `UK`, `DE`, `FR`, `IT`, `ES`, `CA`, `AU`, `SG`. A market subdomain in the URL wins over this field. |
| `sortBy`             | String  | No       | `recommended`                                    | `recommended`, `discount`, `price_low_to_high`, `price_high_to_low`, `rating`, or `newest`. Sorts each returned page.  |
| `onlyPromoCodes`     | Boolean | No       | `false`                                          | Keep deals that carry a typed promo code.                                                                              |
| `onlyCoupons`        | Boolean | No       | `false`                                          | Keep deals that carry a clip-at-checkout coupon.                                                                       |
| `minDiscountPercent` | Integer | No       | `0`                                              | Drop deals below this discount. `0` keeps everything.                                                                  |
| `maxItems`           | Integer | No       | `20`                                             | Stop after this many deals.                                                                                            |
| `maxPages`           | Integer | No       | `5`                                              | Safety cap on pagination depth per source.                                                                             |
| `proxyConfiguration` | Object  | No       | Apify Residential proxy                          | Enabled by default. Disable it or change the group if your network reaches the site directly.                          |

`query` takes precedence over `startUrls`, because the input schema also ships a default URL. Leave `query` empty to scrape the URLs, and clear the URL list when you switch to keyword search so the submitted form shows one mode.

## Output data

| Field                        | Type    | Description                                 |
| ---------------------------- | ------- | ------------------------------------------- |
| `dealId`                     | String  | DealSeek deal identity, stable across runs  |
| `asin`                       | String  | Amazon product id                           |
| `parentAsin`                 | String  | Parent product for variation families       |
| `title`                      | String  | Product title                               |
| `brandName`                  | String  | Brand                                       |
| `category`                   | String  | Amazon category                             |
| `subcategory`                | String  | Amazon subcategory                          |
| `price`                      | Number  | Current Amazon price before the deal code   |
| `discountedPrice`            | Number  | Price after the deal                        |
| `listPrice`                  | Number  | Reference list price                        |
| `discountPercentage`         | Number  | Advertised discount                         |
| `stackingDiscountPercentage` | Number  | Discount when the code and price drop stack |
| `priceDropPercentage`        | Number  | Recent price drop, when one is recorded     |
| `listPriceSavingsPercentage` | Number  | Savings against the list price              |
| `currency`                   | String  | Marketplace currency                        |
| `promoCode`                  | String  | Primary promo code                          |
| `couponValue`                | String  | Coupon text, for example `20%`              |
| `hasPromoCode`               | Boolean | Deal carries a typed code                   |
| `hasCoupon`                  | Boolean | Deal carries a checkout coupon              |
| `hasLightningDeal`           | Boolean | Lightning deal flag                         |
| `hasPriceDrop`               | Boolean | Price drop flag                             |
| `hasBrandDeal`               | Boolean | Brand deal flag                             |
| `discountTypes`              | Array   | Deal mechanics, for example `page_promo`    |
| `merchantName`               | String  | Seller or merchant                          |
| `merchantId`                 | String  | Merchant id                                 |
| `isFba`                      | Boolean | Fulfilled by Amazon                         |
| `isAmazonChoice`             | Boolean | Amazon's Choice badge                       |
| `avgRating`                  | Number  | Average rating                              |
| `ratingsCount`               | Number  | Number of ratings                           |
| `likesCount`                 | Number  | DealSeek likes                              |
| `boughtPastMonth`            | Number  | Units bought in the past month              |
| `image`                      | String  | Product image URL                           |
| `color`                      | String  | Color, when listed                          |
| `size`                       | String  | Size, when listed                           |
| `availableSizes`             | Array   | Available sizes                             |
| `dealUrl`                    | String  | DealSeek product page                       |
| `amazonUrl`                  | String  | Amazon product page for the market          |
| `market`                     | String  | Marketplace code                            |
| `marketplaceId`              | String  | Amazon marketplace id                       |
| `createdAt`                  | String  | When the deal was first seen                |
| `lastUpdated`                | String  | Last price or code update                   |
| `expiredAt`                  | String  | Deal expiry, when the deal has one          |

## Usage examples

### Scrape a collection

```json
{
    "startUrls": ["https://sa.dealseek.com/collections/top_50"],
    "maxItems": 50
}
```

### Promo codes with a discount floor

```json
{
    "startUrls": ["https://dealseek.com/promo-codes"],
    "market": "US",
    "onlyPromoCodes": true,
    "minDiscountPercent": 40,
    "maxItems": 100
}
```

### Keyword search in Germany

```json
{
    "query": "kaffeemaschine",
    "market": "DE",
    "sortBy": "discount",
    "maxItems": 30
}
```

### Track a brand and a single product

```json
{
    "startUrls": ["https://dealseek.com/brand/apple", "https://dealseek.com/dp/B07T5BN3P2"],
    "maxItems": 50
}
```

### Compare two markets

```json
{
    "startUrls": ["https://sa.dealseek.com/collections/top_50", "https://de.dealseek.com/collections/top_50"],
    "maxItems": 100
}
```

When you mix URLs from different markets, each URL keeps its own marketplace, and `market` and `currency` on each row show which one produced it.

## Sample output

One row from a real run on the Top 50 collection in Saudi Arabia:

```json
{
    "dealId": "B07T5BN3P2-A2XPWB6MYN7ZDK-24.97-22.47----NOVSAVINGS10-10%-0-0.00--1-64.00-m_A17E79C6D8DWNP",
    "asin": "B07T5BN3P2",
    "parentAsin": "B0D9C4X6MK",
    "title": "SKIN1004 Madagascar Centella Light Cleansing Oil 200ml",
    "brandName": "SKIN1004",
    "category": "Beauty",
    "subcategory": "Skin Care",
    "market": "SA",
    "currency": "SAR",
    "price": 24.97,
    "discountedPrice": 22.47,
    "listPrice": 69.77,
    "discountPercentage": 67.79,
    "priceDropPercentage": 23.1,
    "promoCode": "NOVSAVINGS10",
    "hasPromoCode": true,
    "hasCoupon": false,
    "avgRating": 4.5,
    "ratingsCount": 12791,
    "boughtPastMonth": 600,
    "dealUrl": "https://sa.dealseek.com/dp/B07T5BN3P2",
    "amazonUrl": "https://www.amazon.sa/dp/B07T5BN3P2"
}
```

## Tips for best results

- Start with one collection and `maxItems` at 50 to see the shape of the data.
- Use `sortBy: "discount"` with `minDiscountPercent` when you only care about deep markdowns. Keep `maxItems` at 100 or less per source so the sorted set fits in one page, because DealSeek restarts its order on later pages.
- Product pages and bare ASINs return the deals DealSeek currently lists for that product, not every historical price.
- A collection holds at most 50 deals. For a wider sweep, use a category or a keyword search and raise `maxPages`.
- Set `market` yourself for keyword-only runs. URL runs already carry the market from the subdomain.

## Frequently asked questions

### Do I need an Apify Proxy?

Apify Residential proxy is on by default because DealSeek may reject datacenter and cloud IPs. If your own network reaches the site directly, set `proxyConfiguration.useApifyProxy` to `false`.

### Why did a keyword return only a few deals?

DealSeek only lists deals that are live in that market. A narrow product in a small marketplace can have a handful of matching deals. The actor reports the real count instead of padding the dataset.

### Why is a field missing from some rows?

Fields such as `couponValue`, `color`, or `expiredAt` only appear when DealSeek has that value, and the actor leaves empty fields out of that row.

### Can I run this on a schedule?

Yes. Save the input as a task and schedule it hourly or daily. Every row carries `dealId`, so you can dedupe across runs.

### Can I export to CSV or Excel?

Yes. Apify datasets export to JSON, CSV, Excel, XML, and HTML.

### Does it scrape product reviews?

No. The actor collects deal and product fields, and it copies ratings and rating counts as DealSeek shows them.

## Integrations

- Google Sheets for a live deal sheet.
- Webhooks to push new deals into Slack, Discord, or a newsletter tool.
- Make, Zapier, or n8n for no-code automations.
- The Apify API to read the dataset from your own application.

## Related Actors

- [Woot by Amazon Scraper](https://apify.com/shahidirfan/Woot-By-Amazon-Scraper) - Collect deals listed on Woot

## Support

Open an issue on the actor page for bugs or field requests. Include the run id and the input that produced the problem.

## Legal notice

This actor collects publicly available deal data. You are responsible for how you use it and for complying with applicable laws and the terms of the websites involved. Amazon prices and coupon availability change without notice.
