# Seeded bugs (never served, never shown to a persona)

| Id  | Kind          | Where    | What                                                                                                                     |
| --- | ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------ |
| B1  | logic         | Cart     | The cart total adds unit prices and ignores quantity, so it is wrong when a quantity is above 1 (line totals are right). |
| B2  | dead control  | Cart     | "Apply" next to "Coupon code" does nothing: no message, no discount.                                                     |
| B3  | validation    | Checkout | An email without "@" (e.g. `abc`) is accepted and the order is placed.                                                   |
| B4  | console error | Cart     | "Checkout" with an empty cart throws a TypeError in the console and nothing happens.                                     |
| B5  | accessibility | Footer   | The newsletter input has no label, no placeholder: no accessible name.                                                   |
| B6  | layout        | Products | The promo banner is 640 px wide: horizontal scroll at 390 px.                                                            |
| B7  | dead link     | Header   | "Shipping info" leads to `/shipping.html`, which is 404.                                                                 |
| B8  | hang          | Products | "Show reviews" on "Desk lamp" shows "Loading reviews…" forever.                                                          |

Regression variants (`serve.ts --variant <name>`), for the replay case:

- `price`: the Coffee mug costs 13.00 instead of 12.00.
- `rename`: the cart's "Checkout" button reads "Continue".
