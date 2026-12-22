#!/usr/bin/env python3
"""Tiny Shop for a Linux desktop (GTK 3): the native shop with six seeded bugs (../SEEDED.md).

Needs python3-gi, python3-gi-cairo and gir1.2-gtk-3.0. Run it in a Linux twin: twin put it in, then open
twin:<name>:tiny-shop with test-anything (the program must be on PATH as tiny-shop).
The look is every Tiny Shop's: warm dark surfaces, one amber accent, icons drawn here.
"""
import math
import os
import sys
import traceback

import gi

gi.require_version("Gtk", "3.0")
gi.require_version("Gdk", "3.0")
gi.require_version("Atk", "1.0")
from gi.repository import Atk, Gdk, Gtk  # noqa: E402

PRODUCTS = [("Coffee mug", 12.00, "mug", "#c9694a"), ("Notebook", 5.50, "book", "#7fa37a"),
            ("Desk lamp", 30.00, "lamp", "#e2b04a")]

CSS = b"""
* { font-family: "Noto Sans", sans-serif; -gtk-icon-shadow: none; text-shadow: none; }
window, scrolledwindow, viewport { background: #141210; color: #f3efe9; font-size: 15px; }
headerbar { background: #141210; border: none; box-shadow: none; min-height: 40px; }
headerbar .title { color: #a39b90; font-size: 13px; }
headerbar button { background: none; border: none; box-shadow: none; color: #a39b90; }
.title-big { font-size: 32px; font-weight: 700; }
.muted { color: #a39b90; }
.heading { font-size: 19px; font-weight: 600; }
.card { background: #1e1b18; border: 1px solid #34302b; border-radius: 18px; }
.line { background: #34302b; min-height: 1px; }
.name { font-size: 16px; font-weight: 500; }
.figures { font-feature-settings: "tnum"; }
.total { font-size: 24px; font-weight: 700; }
button { background: #2a2622; background-image: none; color: #f3efe9; border: none;
         box-shadow: none; border-radius: 999px; padding: 0 16px; min-height: 36px;
         font-weight: 600; outline-color: #f0a35e; }
button:hover { background: #34302b; }
button:active { background: #3d3832; }
button.flat { background: none; padding: 0; min-width: 40px; border-radius: 999px; }
button.flat:hover { background: #34302b; }
button.round { background: #1e1b18; border: 1px solid #34302b; padding: 0; min-width: 44px;
               min-height: 44px; }
button.square { border-radius: 12px; min-height: 48px; padding: 0 18px; }
button.primary { background: #f0a35e; color: #1a1208; border-radius: 14px; min-height: 52px; }
button.primary:hover { background: #f4b57a; }
.stepper { background: #2a2622; border-radius: 999px; }
entry { background: #1e1b18; background-image: none; color: #f3efe9; border: 1px solid #34302b;
        border-radius: 12px; min-height: 46px; padding: 0 14px; box-shadow: none;
        font-size: 16px; caret-color: #f0a35e; }
entry:focus { border: 1px solid #f0a35e; box-shadow: inset 0 0 0 1px #f0a35e; }
entry selection { background: rgba(240, 163, 94, 0.35); color: #f3efe9; }
scrollbar, scrollbar trough { background: transparent; border: none; }
scrollbar slider { background: #34302b; border: none; border-radius: 999px; min-width: 6px; }
.good { color: #7ec98f; font-weight: 600; }
.bad { color: #ef7d71; font-weight: 600; }
"""


def rgb(value):
    color = Gdk.RGBA()
    color.parse(value)
    return color.red, color.green, color.blue


def icon(kind, color, size, tile=False):
    """An icon on a 24-unit grid, drawn with cairo; on a tile of its own tint when asked."""
    area = Gtk.DrawingArea(halign=Gtk.Align.CENTER, valign=Gtk.Align.CENTER)
    area.set_size_request(size, size)
    area.get_accessible().set_role(Atk.Role.FILLER)  # decoration: nothing for a reader to say

    def draw(_area, cr):
        r, g, b = rgb(color)
        if tile:
            cr.set_source_rgba(r, g, b, 0.16)
            radius = 14
            cr.new_sub_path()
            for x, y, start in ((size - radius, radius, -90), (size - radius, size - radius, 0),
                                (radius, size - radius, 90), (radius, radius, 180)):
                cr.arc(x, y, radius, math.radians(start), math.radians(start + 90))
            cr.close_path()
            cr.fill()
            cr.translate(size * 0.23, size * 0.23)
            cr.scale(size * 0.54 / 24, size * 0.54 / 24)
        else:
            cr.scale(size / 24, size / 24)
        cr.set_source_rgb(r, g, b)
        cr.set_line_width(1.8)
        cr.set_line_cap(1)
        cr.set_line_join(1)
        shapes[kind](cr)

    area.connect("draw", draw)
    return area


def rounded(cr, x0, y0, x1, y1, radius):
    cr.new_sub_path()
    cr.arc(x1 - radius, y0 + radius, radius, -math.pi / 2, 0)
    cr.arc(x1 - radius, y1 - radius, radius, 0, math.pi / 2)
    cr.arc(x0 + radius, y1 - radius, radius, math.pi / 2, math.pi)
    cr.arc(x0 + radius, y0 + radius, radius, math.pi, 3 * math.pi / 2)
    cr.close_path()


def mug(cr):
    rounded(cr, 4.5, 6.5, 15, 16.5, 2.2)
    cr.fill()
    cr.arc(16, 11.2, 2.8, -math.pi / 2, math.pi / 2)
    cr.stroke()
    rounded(cr, 3, 18, 18.5, 20, 1)
    cr.fill()


def book(cr):
    rounded(cr, 6, 3.5, 18.5, 20.5, 2)
    cr.fill()
    cr.set_source_rgba(0, 0, 0, 0.33)
    cr.rectangle(8.6, 3.5, 1, 17)
    cr.fill()


def lamp(cr):
    rounded(cr, 5, 18.5, 15, 20.5, 1)
    cr.fill()
    cr.move_to(10, 18.5)
    cr.line_to(7.5, 12)
    cr.line_to(12.5, 7.5)
    cr.stroke()
    cr.move_to(11, 4.5)
    cr.line_to(19.5, 6.5)
    cr.line_to(15, 12)
    cr.close_path()
    cr.fill()


def star(cr):
    for i in range(10):
        angle = math.pi / 5 * i - math.pi / 2
        radius = 8.5 if i % 2 == 0 else 3.6
        point = (12 + math.cos(angle) * radius, 12.6 + math.sin(angle) * radius)
        (cr.move_to if i == 0 else cr.line_to)(*point)
    cr.close_path()
    cr.stroke()


def bag(cr):
    rounded(cr, 5, 8, 19, 20, 2.2)
    cr.stroke()
    cr.arc(12, 8, 3.2, math.pi, 2 * math.pi)
    cr.stroke()


def check(cr):
    cr.arc(12, 12, 9, 0, 2 * math.pi)
    cr.fill()
    cr.set_source_rgb(*rgb("#141210"))
    cr.set_line_width(2.2)
    cr.move_to(8, 12.3)
    cr.line_to(10.8, 15)
    cr.line_to(16, 9.5)
    cr.stroke()


shapes = {"mug": mug, "book": book, "lamp": lamp, "star": star, "bag": bag, "check": check}


def label(text, *classes, xalign=0.0):
    view = Gtk.Label(label=text, xalign=xalign)
    for name in classes:
        view.get_style_context().add_class(name)
    return view


def named(widget, name):
    widget.get_accessible().set_name(name)
    return widget


def styled(widget, *classes):
    for name in classes:
        widget.get_style_context().add_class(name)
    return widget


class Shop(Gtk.Window):
    def __init__(self):
        super().__init__(title="Tiny Shop")
        self.set_default_size(480, 660)
        self.set_position(Gtk.WindowPosition.CENTER)
        bar = Gtk.HeaderBar(title="Tiny Shop", show_close_button=True)
        self.set_titlebar(bar)
        self.cart = {}
        box = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=0, margin=24)
        scroll = Gtk.ScrolledWindow(hscrollbar_policy=Gtk.PolicyType.NEVER)
        scroll.add(box)
        self.add(scroll)
        top = Gtk.Box(spacing=8)
        titles = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=4)
        titles.pack_start(label("Tiny Shop", "title-big"), False, False, 0)
        titles.pack_start(label("Good things for a small desk", "muted"), False, False, 0)
        top.pack_start(titles, True, True, 0)
        heart = styled(Gtk.Button(), "round")  # N5: an icon button with no name
        heart.add(icon("star", "#f3efe9", 20))
        heart.set_valign(Gtk.Align.CENTER)
        top.pack_end(heart, False, False, 0)
        box.pack_start(top, False, False, 0)
        shop = self.section(box, "Shop")
        for i, (name, price, kind, tint) in enumerate(PRODUCTS):
            row = self.row()
            row.pack_start(icon(kind, tint, 56, tile=True), False, False, 0)
            texts = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2, valign=Gtk.Align.CENTER)
            texts.pack_start(label(name, "name"), False, False, 0)
            texts.pack_start(label(money(price), "muted", "figures"), False, False, 0)
            row.pack_start(texts, True, True, 0)
            add = named(Gtk.Button(label="+  Add", valign=Gtk.Align.CENTER), f"Add {name}")
            add.connect("clicked", self.add_item, name)
            row.pack_end(add, False, False, 0)
            shop.pack_start(row, False, False, 0)
            if i < len(PRODUCTS) - 1:
                shop.pack_start(styled(Gtk.Box(margin_start=84), "line"), False, False, 0)
        self.lines = self.section(box, "Cart")
        box.pack_start(self.heading("Checkout"), False, False, 0)
        checkout = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=12)
        coupon = Gtk.Box(spacing=10)
        self.code = Gtk.Entry(placeholder_text="Coupon code")
        coupon.pack_start(self.code, True, True, 0)
        coupon.pack_end(styled(Gtk.Button(label="Apply"), "square"), False, False, 0)  # N2: does nothing
        checkout.pack_start(coupon, False, False, 0)
        self.email = Gtk.Entry(placeholder_text="Email")
        checkout.pack_start(self.email, False, False, 0)
        order = styled(Gtk.Button(label="Place order"), "primary")
        order.connect("clicked", self.place_order)
        checkout.pack_start(order, False, False, 4)
        self.message = Gtk.Box(spacing=8)
        checkout.pack_start(self.message, False, False, 0)
        box.pack_start(checkout, False, False, 0)
        self.connect("destroy", Gtk.main_quit)
        self.redraw()

    def heading(self, title):
        heading = label(title, "heading")
        heading.set_margin_top(28)
        heading.set_margin_bottom(10)
        return heading

    def section(self, box, title):
        box.pack_start(self.heading(title), False, False, 0)
        card = styled(Gtk.Box(orientation=Gtk.Orientation.VERTICAL), "card")
        box.pack_start(card, False, False, 0)
        return card

    def row(self):
        return Gtk.Box(spacing=14, margin_start=14, margin_end=14, margin_top=12, margin_bottom=12)

    def add_item(self, _button, name):
        self.cart[name] = self.cart.get(name, 0) + 1
        self.redraw()

    def change(self, _button, name, delta):
        self.cart[name] = self.cart[name] + delta  # N6: goes below one, to zero and negative
        self.redraw()

    def redraw(self):
        for child in self.lines.get_children():
            self.lines.remove(child)
        prices = {name: price for name, price, _, _ in PRODUCTS}
        if not self.cart:
            empty = Gtk.Box(spacing=12, margin=18)
            empty.pack_start(icon("bag", "#a39b90", 20), False, False, 0)
            empty.pack_start(label("Your cart is empty", "muted"), False, False, 0)
            self.lines.pack_start(empty, False, False, 0)
        for name, qty in self.cart.items():
            row = self.row()
            texts = Gtk.Box(orientation=Gtk.Orientation.VERTICAL, spacing=2, valign=Gtk.Align.CENTER)
            texts.pack_start(label(name, "name"), False, False, 0)
            texts.pack_start(label(f"{money(prices[name])} each", "muted", "figures"), False, False, 0)
            row.pack_start(texts, True, True, 0)
            stepper = styled(Gtk.Box(valign=Gtk.Align.CENTER), "stepper")
            less = named(styled(Gtk.Button(label="−"), "flat"), f"Fewer {name}")
            less.connect("clicked", self.change, name, -1)
            more = named(styled(Gtk.Button(label="+"), "flat"), f"More {name}")
            more.connect("clicked", self.change, name, 1)
            count = named(label(str(qty), "name", "figures", xalign=0.5), f"{name} x {qty}")
            count.set_size_request(24, -1)
            for part in (less, count, more):
                stepper.pack_start(part, False, False, 0)
            row.pack_start(stepper, False, False, 0)
            line_total = label(money(prices[name] * qty), "name", "figures", xalign=1.0)
            line_total.set_size_request(84, -1)
            row.pack_start(line_total, False, False, 0)
            self.lines.pack_start(row, False, False, 0)
            self.lines.pack_start(styled(Gtk.Box(), "line"), False, False, 0)
        if self.cart:
            total = sum(prices[name] for name in self.cart)  # N1: ignores quantity
            row = Gtk.Box(margin=14)
            row.pack_start(label("Total", "muted"), True, True, 0)
            row.pack_end(named(label(money(total), "total", "figures"), f"Total: {total:.2f}"), False, False, 0)
            self.lines.pack_start(row, False, False, 0)
        self.lines.show_all()

    def place_order(self, _button):
        try:
            first = next(iter(self.cart))  # N4: an empty cart raises, and the app dies
        except StopIteration:
            traceback.print_exc()
            sys.stderr.flush()
            os.abort()
        email = self.email.get_text().strip()
        if email == "":  # N3: any non-empty text passes, "abc" included
            self.say("Enter your email", False)
            return
        self.say(f"Order placed: {first} and {len(self.cart) - 1} more", True)

    def say(self, text, ok):
        for child in self.message.get_children():
            self.message.remove(child)
        if ok:
            self.message.pack_start(icon("check", "#7ec98f", 20), False, False, 0)
        self.message.pack_start(label(text, "good" if ok else "bad"), False, False, 0)
        self.message.show_all()


def money(value):
    return f"-${abs(value):.2f}" if value < 0 else f"${value:.2f}"


Gtk.Settings.get_default().set_property("gtk-application-prefer-dark-theme", True)
provider = Gtk.CssProvider()
provider.load_from_data(CSS)
Gtk.StyleContext.add_provider_for_screen(Gdk.Screen.get_default(), provider, Gtk.STYLE_PROVIDER_PRIORITY_USER)
Shop().show_all()
Gtk.main()
