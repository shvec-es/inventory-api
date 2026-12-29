# Stock is computed from permanent Movements

We do not store a Product's Stock. Each time it is needed, we compute it as the sum of the Product's Movements, which are never changed or deleted, so Stock can never disagree with the history. A Write-off checks the Stock and inserts the Movement in one transaction, so Stock cannot become negative.

Quantities are stored as integers in thousandths of the Unit (1.5 kg is `1500`), while the API uses ordinary numbers. Floating-point sums collect errors, and such an error could reject a Write-off of the whole Stock.

## Considered Options

- **A stock column on the Product**: faster to read, but it is a second source of truth that every write must keep in step with the Movements.
- **Editing or deleting Movements**: simpler for fixing a mistake, but the history would no longer show who recorded what. A mistake is corrected by an opposite Movement instead.
- **Floating-point quantities**: need no conversion, but are not exact.

## Consequences

- Reading Stock gets slower as the history grows. The Movements need an index by Product.
- A quantity has at most three decimal places. More precision would require migrating the stored data.
- A Product's Unit cannot change after its first Movement, because that would change the meaning of the recorded quantities.
- A mistaken Receipt can be corrected only up to the current Stock.
