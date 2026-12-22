package com.localix.tinyshop;

import android.app.Activity;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.EditText;
import android.widget.ImageButton;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;

/** Tiny Shop for Android: the native shop with six seeded bugs (../SEEDED.md), plain views only. */
public class MainActivity extends Activity {
  private static final String[] NAMES = {"Coffee mug", "Notebook", "Desk lamp"};
  private static final double[] PRICES = {12.00, 5.50, 30.00};
  private static final Ui.Shape[] SHAPES = {Ui.Shape.MUG, Ui.Shape.BOOK, Ui.Shape.LAMP};
  private static final int[] TINTS = {Ui.CLAY, Ui.SAGE, Ui.AMBER};
  private static final int WRAP = ViewGroup.LayoutParams.WRAP_CONTENT, FILL = ViewGroup.LayoutParams.MATCH_PARENT;
  private final Map<String, Integer> cart = new LinkedHashMap<>();
  private Ui ui;
  private LinearLayout lines;
  private TextView message;
  private EditText email;

  @Override
  protected void onCreate(Bundle state) {
    super.onCreate(state);
    ui = new Ui(this);
    getWindow().getDecorView().setBackgroundColor(Ui.GROUND);
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    box.setPadding(ui.dp(20), ui.dp(16), ui.dp(20), ui.dp(24));
    box.addView(header());
    lines = card();
    for (int i = 0; i < NAMES.length; i++) lines.addView(productRow(i));
    box.addView(section("Shop", lines));
    lines = card();
    box.addView(section("Cart", lines));
    box.addView(checkout());
    // The content scrolls between the system bars, never under them.
    ScrollView scroll = new ScrollView(this);
    scroll.setClipToPadding(true);
    scroll.setOnApplyWindowInsetsListener((view, insets) -> {
      int bottom = insets.getSystemWindowInsetBottom();
      if (android.os.Build.VERSION.SDK_INT >= 30) {
        int both = android.view.WindowInsets.Type.systemBars() | android.view.WindowInsets.Type.ime();
        bottom = insets.getInsets(both).bottom;
      }
      view.setPadding(0, insets.getSystemWindowInsetTop(), 0, bottom);
      view.post(() -> keepFocusInSight(scroll));
      return insets;
    });
    scroll.addView(box);
    setContentView(scroll);
    redraw();
  }

  /** The field being typed into stays above the keyboard. */
  private void keepFocusInSight(ScrollView scroll) {
    View focused = getCurrentFocus();
    if (focused == null) return;
    android.graphics.Rect place = new android.graphics.Rect();
    focused.getDrawingRect(place);
    scroll.offsetDescendantRectToMyCoords(focused, place);
    int seen = scroll.getHeight() - scroll.getPaddingTop() - scroll.getPaddingBottom();
    int below = place.bottom + ui.dp(24) - (scroll.getScrollY() + seen);
    if (below > 0) scroll.smoothScrollBy(0, below);
  }

  private View header() {
    LinearLayout top = new LinearLayout(this);
    top.setGravity(Gravity.CENTER_VERTICAL);
    LinearLayout titles = new LinearLayout(this);
    titles.setOrientation(LinearLayout.VERTICAL);
    titles.addView(ui.text("Tiny Shop", 34, Ui.BOLD, Ui.TEXT));
    TextView tagline = ui.text("Good things for a small desk", 15, Ui.REGULAR, Ui.MUTED);
    tagline.setPadding(0, ui.dp(6), 0, 0);
    titles.addView(tagline);
    top.addView(titles, new LinearLayout.LayoutParams(0, WRAP, 1));
    ImageButton star = new ImageButton(this); // N5: an icon button with no content description
    star.setImageDrawable(new Ui.Icon(Ui.Shape.STAR, Ui.TEXT));
    star.setBackground(oval());
    star.setPadding(ui.dp(12), ui.dp(12), ui.dp(12), ui.dp(12));
    star.setScaleType(ImageView.ScaleType.FIT_CENTER);
    top.addView(star, new LinearLayout.LayoutParams(ui.dp(44), ui.dp(44)));
    return top;
  }

  private android.graphics.drawable.GradientDrawable oval() {
    android.graphics.drawable.GradientDrawable shape = ui.box(Ui.SURFACE, Ui.LINE, 0);
    shape.setShape(android.graphics.drawable.GradientDrawable.OVAL);
    return shape;
  }

  private LinearLayout card() {
    LinearLayout card = new LinearLayout(this);
    card.setOrientation(LinearLayout.VERTICAL);
    card.setBackground(ui.box(Ui.SURFACE, Ui.LINE, 18));
    return card;
  }

  private View section(String title, View body) {
    LinearLayout section = new LinearLayout(this);
    section.setOrientation(LinearLayout.VERTICAL);
    section.setPadding(0, ui.dp(28), 0, 0);
    TextView heading = ui.text(title, 20, Ui.MEDIUM, Ui.TEXT);
    heading.setPadding(0, 0, 0, ui.dp(10));
    section.addView(heading);
    section.addView(body, new LinearLayout.LayoutParams(FILL, WRAP));
    return section;
  }

  private LinearLayout row() {
    LinearLayout row = new LinearLayout(this);
    row.setGravity(Gravity.CENTER_VERTICAL);
    row.setPadding(ui.dp(14), ui.dp(12), ui.dp(14), ui.dp(12));
    return row;
  }

  private View productRow(int i) {
    final String name = NAMES[i];
    LinearLayout wrap = new LinearLayout(this);
    wrap.setOrientation(LinearLayout.VERTICAL);
    LinearLayout row = row();
    ImageView tile = new ImageView(this);
    tile.setImageDrawable(new Ui.Icon(SHAPES[i], TINTS[i]));
    tile.setBackground(ui.box((TINTS[i] & 0x00FFFFFF) | 0x29000000, 0, 14));
    tile.setPadding(ui.dp(13), ui.dp(13), ui.dp(13), ui.dp(13));
    row.addView(tile, new LinearLayout.LayoutParams(ui.dp(56), ui.dp(56)));
    LinearLayout texts = new LinearLayout(this);
    texts.setOrientation(LinearLayout.VERTICAL);
    texts.setPadding(ui.dp(14), 0, ui.dp(8), 0);
    texts.addView(ui.text(name, 17, Ui.MEDIUM, Ui.TEXT));
    TextView price = ui.figures(money(PRICES[i]), 15, Ui.REGULAR, Ui.MUTED);
    price.setPadding(0, ui.dp(4), 0, 0);
    texts.addView(price);
    row.addView(texts, new LinearLayout.LayoutParams(0, WRAP, 1));
    Button add = ui.button("+  Add", "Add " + name, Ui.RAISED, Ui.TEXT, 18);
    add.setOnClickListener(v -> addItem(name));
    row.addView(add, new LinearLayout.LayoutParams(WRAP, ui.dp(36)));
    wrap.addView(row);
    if (i < NAMES.length - 1) {
      LinearLayout.LayoutParams line = new LinearLayout.LayoutParams(FILL, 1);
      line.leftMargin = ui.dp(84);
      wrap.addView(ui.divider(), line);
    }
    return wrap;
  }

  private View checkout() {
    LinearLayout box = new LinearLayout(this);
    box.setOrientation(LinearLayout.VERTICAL);
    LinearLayout coupon = new LinearLayout(this);
    EditText code = field("Coupon code", InputType.TYPE_CLASS_TEXT);
    coupon.addView(code, new LinearLayout.LayoutParams(0, ui.dp(48), 1));
    Button apply = ui.button("Apply", null, Ui.RAISED, Ui.TEXT, 12); // N2: does nothing
    LinearLayout.LayoutParams applyAt = new LinearLayout.LayoutParams(WRAP, ui.dp(48));
    applyAt.leftMargin = ui.dp(10);
    coupon.addView(apply, applyAt);
    box.addView(coupon);
    email = field("Email", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS);
    box.addView(email, spaced(ui.dp(48), 12));
    Button order = ui.button("Place order", null, Ui.ACCENT, Ui.ON_ACCENT, 14);
    order.setOnClickListener(v -> placeOrder());
    box.addView(order, spaced(ui.dp(52), 16));
    message = ui.text("", 15, Ui.MEDIUM, Ui.GOOD);
    message.setCompoundDrawablePadding(ui.dp(8));
    message.setGravity(Gravity.CENTER_VERTICAL);
    box.addView(message, spaced(WRAP, 12));
    return section("Checkout", box);
  }

  private LinearLayout.LayoutParams spaced(int height, int top) {
    LinearLayout.LayoutParams at = new LinearLayout.LayoutParams(FILL, height);
    at.topMargin = ui.dp(top);
    return at;
  }

  private EditText field(String hint, int type) {
    EditText field = new EditText(this);
    field.setHint(hint);
    field.setInputType(type);
    field.setSingleLine(true);
    field.setTextSize(17);
    field.setTextColor(Ui.TEXT);
    field.setHintTextColor(Ui.MUTED);
    field.setBackground(ui.field());
    field.setPadding(ui.dp(14), 0, ui.dp(14), 0);
    return field;
  }

  private void addItem(String name) {
    Integer qty = cart.get(name);
    cart.put(name, qty == null ? 1 : qty + 1);
    redraw();
  }

  private void change(String name, int delta) {
    cart.put(name, cart.get(name) + delta); // N6: goes below one, to zero and negative
    redraw();
  }

  private double price(String name) {
    for (int i = 0; i < NAMES.length; i++) if (NAMES[i].equals(name)) return PRICES[i];
    return 0;
  }

  private static String money(double value) {
    return String.format(Locale.US, value < 0 ? "-$%.2f" : "$%.2f", Math.abs(value));
  }

  private void redraw() {
    lines.removeAllViews();
    if (cart.isEmpty()) {
      LinearLayout empty = row();
      empty.setPadding(ui.dp(18), ui.dp(18), ui.dp(18), ui.dp(18));
      TextView words = ui.text("Your cart is empty", 17, Ui.REGULAR, Ui.MUTED);
      words.setCompoundDrawablePadding(ui.dp(12));
      Ui.Icon bag = new Ui.Icon(Ui.Shape.BAG, Ui.MUTED);
      bag.setBounds(0, 0, ui.dp(20), ui.dp(20));
      words.setCompoundDrawables(bag, null, null, null);
      words.setGravity(Gravity.CENTER_VERTICAL);
      empty.addView(words);
      lines.addView(empty);
      return;
    }
    double sum = 0;
    for (Map.Entry<String, Integer> line : cart.entrySet()) {
      lines.addView(cartRow(line.getKey(), line.getValue()));
      lines.addView(ui.divider(), new LinearLayout.LayoutParams(FILL, 1));
      sum += price(line.getKey()); // N1: ignores quantity
    }
    LinearLayout total = row();
    total.setPadding(ui.dp(14), ui.dp(14), ui.dp(14), ui.dp(14));
    total.addView(ui.text("Total", 17, Ui.REGULAR, Ui.MUTED), new LinearLayout.LayoutParams(0, WRAP, 1));
    TextView amount = ui.figures(money(sum), 24, Ui.BOLD, Ui.TEXT);
    amount.setContentDescription(String.format(Locale.US, "Total: %.2f", sum));
    total.addView(amount);
    lines.addView(total);
  }

  private View cartRow(final String name, int qty) {
    LinearLayout row = row();
    LinearLayout texts = new LinearLayout(this);
    texts.setOrientation(LinearLayout.VERTICAL);
    texts.addView(ui.text(name, 17, Ui.MEDIUM, Ui.TEXT));
    TextView each = ui.figures(money(price(name)) + " each", 13, Ui.REGULAR, Ui.MUTED);
    each.setPadding(0, ui.dp(4), 0, 0);
    texts.addView(each);
    row.addView(texts, new LinearLayout.LayoutParams(0, WRAP, 1));
    LinearLayout stepper = new LinearLayout(this);
    stepper.setGravity(Gravity.CENTER_VERTICAL);
    stepper.setBackground(ui.box(Ui.RAISED, 0, 18));
    Button less = ui.button("−", "Fewer " + name, 0, Ui.TEXT, 18);
    less.setTextSize(20);
    less.setOnClickListener(v -> change(name, -1));
    stepper.addView(less, new LinearLayout.LayoutParams(ui.dp(40), ui.dp(36)));
    TextView count = ui.figures(String.valueOf(qty), 17, Ui.MEDIUM, Ui.TEXT);
    count.setGravity(Gravity.CENTER);
    count.setContentDescription(name + " x " + qty);
    stepper.addView(count, new LinearLayout.LayoutParams(ui.dp(24), WRAP));
    Button more = ui.button("+", "More " + name, 0, Ui.TEXT, 18);
    more.setTextSize(20);
    more.setOnClickListener(v -> change(name, 1));
    stepper.addView(more, new LinearLayout.LayoutParams(ui.dp(40), ui.dp(36)));
    row.addView(stepper);
    TextView lineTotal = ui.figures(money(price(name) * qty), 17, Ui.MEDIUM, Ui.TEXT);
    lineTotal.setGravity(Gravity.END);
    row.addView(lineTotal, new LinearLayout.LayoutParams(ui.dp(84), WRAP));
    return row;
  }

  private void placeOrder() {
    String first = cart.isEmpty() ? null : cart.keySet().iterator().next();
    int length = first.length(); // N4: an empty cart throws, and the app dies
    String typed = email.getText().toString().trim();
    if (typed.isEmpty()) { // N3: any non-empty text passes, "abc" included
      say("Enter your email", false);
      return;
    }
    say("Order placed: " + first + " and " + (cart.size() - 1) + " more", length > 0);
  }

  private void say(String words, boolean ok) {
    message.setText(words);
    message.setTextColor(ok ? Ui.GOOD : Ui.BAD);
    Ui.Icon mark = new Ui.Icon(Ui.Shape.CHECK, ok ? Ui.GOOD : Ui.BAD);
    mark.setBounds(0, 0, ui.dp(20), ui.dp(20));
    message.setCompoundDrawables(ok ? mark : null, null, null, null);
  }
}
