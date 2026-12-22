# Tiny Shop: seeded bugs (never shown to a tester)

The same small shop on four systems, with the same six bugs, so one score means the same on each:
Linux (`linux/tiny-shop.py`, GTK 3), Android (`android/`, plain Android views, `build.sh`), and
iPhone and macOS from one SwiftUI source (`swiftui/`, `build.sh` for the Simulator,
`build-macos.sh` for the Mac). None needs Gradle or an Xcode project.

| Id  | Kind          | What                                                                                  |
| --- | ------------- | ------------------------------------------------------------------------------------- |
| N1  | logic         | The cart total adds unit prices and ignores quantity (line totals are right).         |
| N2  | dead control  | "Apply" next to "Coupon code" does nothing.                                           |
| N3  | validation    | An email without "@" (`abc`) is accepted and the order is placed.                     |
| N4  | crash         | "Place order" with an empty cart crashes the app.                                     |
| N5  | accessibility | The icon button at the top right (a heart or a star) has no accessible name.          |
| N6  | logic         | "Fewer" takes a quantity below one: to zero and negative, with a negative line total. |

On an iPhone the tester works by the screen alone (the Simulator gives no tree), so N5, a missing
accessible name, cannot be seen there: an iPhone score is out of five.
