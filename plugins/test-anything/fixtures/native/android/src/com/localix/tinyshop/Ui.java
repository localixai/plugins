package com.localix.tinyshop;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;

/** Tiny Shop's look on Android: the palette every Tiny Shop shares, boxes, buttons and drawn icons. */
final class Ui {
  static final int GROUND = 0xFF141210, SURFACE = 0xFF1E1B18, RAISED = 0xFF2A2622, LINE = 0xFF34302B;
  static final int TEXT = 0xFFF3EFE9, MUTED = 0xFFA39B90, ACCENT = 0xFFF0A35E, ON_ACCENT = 0xFF1A1208;
  static final int CLAY = 0xFFC9694A, SAGE = 0xFF7FA37A, AMBER = 0xFFE2B04A;
  static final int GOOD = 0xFF7EC98F, BAD = 0xFFEF7D71;
  static final Typeface REGULAR = Typeface.create("sans-serif", Typeface.NORMAL);
  static final Typeface MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);
  static final Typeface BOLD = Typeface.create("sans-serif", Typeface.BOLD);

  private final Context context;
  private final float density;

  Ui(Context context) {
    this.context = context;
    this.density = context.getResources().getDisplayMetrics().density;
  }

  int dp(float value) {
    return Math.round(value * density);
  }

  GradientDrawable box(int fill, int stroke, float radius) {
    GradientDrawable shape = new GradientDrawable();
    shape.setColor(fill);
    shape.setCornerRadius(dp(radius));
    if (stroke != 0) shape.setStroke(Math.max(1, dp(1)), stroke);
    return shape;
  }

  /** A field's box: the line colour at rest, the accent while it has focus. */
  Drawable field() {
    StateListDrawable states = new StateListDrawable();
    GradientDrawable focused = box(SURFACE, 0, 12);
    focused.setStroke(dp(1.5f), ACCENT);
    states.addState(new int[] {android.R.attr.state_focused}, focused);
    states.addState(new int[] {}, box(SURFACE, LINE, 12));
    return states;
  }

  TextView text(String value, float sp, Typeface face, int color) {
    TextView view = new TextView(context);
    view.setText(value);
    view.setTextSize(TypedValue.COMPLEX_UNIT_SP, sp);
    view.setTypeface(face);
    view.setTextColor(color);
    view.setIncludeFontPadding(false);
    return view;
  }

  /** Figures that line up in columns. */
  TextView figures(String value, float sp, Typeface face, int color) {
    TextView view = text(value, sp, face, color);
    view.setFontFeatureSettings("tnum");
    return view;
  }

  /** A button with no system chrome: our fill, our corners, dimmed while pressed. */
  Button button(String label, String name, int fill, int color, float radius) {
    Button button = new Button(context);
    button.setText(label);
    button.setAllCaps(false);
    button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 15);
    button.setTypeface(MEDIUM);
    button.setTextColor(color);
    button.setGravity(Gravity.CENTER);
    button.setStateListAnimator(null);
    button.setMinWidth(0);
    button.setMinimumWidth(0);
    button.setMinHeight(0);
    button.setMinimumHeight(0);
    button.setPadding(dp(16), 0, dp(16), 0);
    StateListDrawable states = new StateListDrawable();
    GradientDrawable pressed = box(fill, 0, radius);
    pressed.setAlpha(180);
    states.addState(new int[] {android.R.attr.state_pressed}, pressed);
    states.addState(new int[] {}, box(fill, 0, radius));
    button.setBackground(fill == 0 ? null : states);
    if (name != null) button.setContentDescription(name);
    return button;
  }

  View divider() {
    View line = new View(context);
    line.setBackgroundColor(LINE);
    return line;
  }

  /** The icons, drawn from paths on a 24-unit grid in one stroke weight. */
  enum Shape { MUG, BOOK, LAMP, STAR, CHECK, BAG }

  static final class Icon extends Drawable {
    private final Shape shape;
    private final int color;
    private final Paint fill = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Paint stroke = new Paint(Paint.ANTI_ALIAS_FLAG);

    Icon(Shape shape, int color) {
      this.shape = shape;
      this.color = color;
      fill.setColor(color);
      stroke.setColor(color);
      stroke.setStyle(Paint.Style.STROKE);
      stroke.setStrokeCap(Paint.Cap.ROUND);
      stroke.setStrokeJoin(Paint.Join.ROUND);
      stroke.setStrokeWidth(1.8f);
    }

    @Override
    public void draw(Canvas canvas) {
      float size = Math.min(getBounds().width(), getBounds().height());
      canvas.save();
      canvas.translate(getBounds().exactCenterX() - size / 2, getBounds().exactCenterY() - size / 2);
      canvas.scale(size / 24f, size / 24f);
      switch (shape) {
        case MUG:
          canvas.drawRoundRect(new RectF(4.5f, 6.5f, 15f, 16.5f), 2.2f, 2.2f, fill);
          canvas.drawArc(new RectF(13.2f, 8.4f, 18.8f, 14f), -90, 180, false, stroke);
          canvas.drawRoundRect(new RectF(3f, 18f, 18.5f, 20f), 1f, 1f, fill);
          break;
        case BOOK:
          canvas.drawRoundRect(new RectF(6f, 3.5f, 18.5f, 20.5f), 2f, 2f, fill);
          Paint spine = new Paint(fill);
          spine.setColor(0x55000000);
          canvas.drawRect(new RectF(8.6f, 3.5f, 9.6f, 20.5f), spine);
          break;
        case LAMP:
          canvas.drawRoundRect(new RectF(5f, 18.5f, 15f, 20.5f), 1f, 1f, fill);
          Path arm = new Path();
          arm.moveTo(10f, 18.5f);
          arm.lineTo(7.5f, 12f);
          arm.lineTo(12.5f, 7.5f);
          canvas.drawPath(arm, stroke);
          Path shade = new Path();
          shade.moveTo(11f, 4.5f);
          shade.lineTo(19.5f, 6.5f);
          shade.lineTo(15f, 12f);
          shade.close();
          canvas.drawPath(shade, fill);
          break;
        case STAR:
          Path star = new Path();
          for (int i = 0; i < 10; i++) {
            double angle = Math.PI / 5 * i - Math.PI / 2;
            float radius = i % 2 == 0 ? 8.5f : 3.6f;
            float x = 12 + (float) (Math.cos(angle) * radius), y = 12.6f + (float) (Math.sin(angle) * radius);
            if (i == 0) star.moveTo(x, y);
            else star.lineTo(x, y);
          }
          star.close();
          canvas.drawPath(star, stroke);
          break;
        case CHECK:
          canvas.drawCircle(12, 12, 9, fill);
          Paint mark = new Paint(stroke);
          mark.setColor(GROUND);
          mark.setStrokeWidth(2.2f);
          Path tick = new Path();
          tick.moveTo(8f, 12.3f);
          tick.lineTo(10.8f, 15f);
          tick.lineTo(16f, 9.5f);
          canvas.drawPath(tick, mark);
          break;
        case BAG:
          canvas.drawRoundRect(new RectF(5f, 8f, 19f, 20f), 2.2f, 2.2f, stroke);
          canvas.drawArc(new RectF(8.8f, 4f, 15.2f, 11f), 180, 180, false, stroke);
          break;
      }
      canvas.restore();
    }

    @Override
    public void setAlpha(int alpha) {}

    @Override
    public void setColorFilter(android.graphics.ColorFilter filter) {}

    @Override
    public int getOpacity() {
      return android.graphics.PixelFormat.TRANSLUCENT;
    }
  }
}
