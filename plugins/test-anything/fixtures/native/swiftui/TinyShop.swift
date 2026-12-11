// Tiny Shop in SwiftUI, for iPhone and macOS: the native shop with six seeded bugs (../SEEDED.md).
// Built by build.sh (the Simulator) and build-macos.sh, with no Xcode project.
import SwiftUI

struct Product {
  let name: String
  let price: Double
  let symbol: String
  let tint: Color
}

let products = [
  Product(name: "Coffee mug", price: 12.00, symbol: "cup.and.saucer.fill", tint: Palette.clay),
  Product(name: "Notebook", price: 5.50, symbol: "book.closed.fill", tint: Palette.sage),
  Product(name: "Desk lamp", price: 30.00, symbol: "lamp.desk.fill", tint: Palette.amber),
]

func product(_ name: String) -> Product { products.first { $0.name == name }! }
func money(_ value: Double) -> String { String(format: value < 0 ? "-$%.2f" : "$%.2f", abs(value)) }

/// One palette for every Tiny Shop: warm dark surfaces, one amber accent.
enum Palette {
  static let ground = Color(red: 0.078, green: 0.071, blue: 0.063)
  static let surface = Color(red: 0.118, green: 0.106, blue: 0.094)
  static let raised = Color(red: 0.165, green: 0.149, blue: 0.133)
  static let line = Color(red: 0.204, green: 0.188, blue: 0.169)
  static let text = Color(red: 0.953, green: 0.937, blue: 0.914)
  static let muted = Color(red: 0.639, green: 0.608, blue: 0.565)
  static let accent = Color(red: 0.941, green: 0.639, blue: 0.369)
  static let onAccent = Color(red: 0.102, green: 0.071, blue: 0.031)
  static let clay = Color(red: 0.788, green: 0.412, blue: 0.290)
  static let sage = Color(red: 0.498, green: 0.639, blue: 0.478)
  static let amber = Color(red: 0.886, green: 0.690, blue: 0.290)
  static let good = Color(red: 0.494, green: 0.788, blue: 0.561)
  static let bad = Color(red: 0.937, green: 0.490, blue: 0.443)
}

@main
struct TinyShopApp: App {
  var body: some Scene {
    WindowGroup {
      ShopView().preferredColorScheme(.dark)
      #if os(macOS)
        .frame(minWidth: 420, minHeight: 720)
      #endif
    }
  }
}

struct ShopView: View {
  @State private var cart: [(name: String, qty: Int)] = []
  @State private var code = ""
  @State private var email = ""
  @State private var message: (text: String, ok: Bool)? = nil

  var total: Double { cart.reduce(0) { $0 + product($1.name).price } } // N1: ignores quantity

  var body: some View {
    ScrollView {
      VStack(alignment: .leading, spacing: 28) {
        header
        section("Shop") { ForEach(products, id: \.name) { item in productRow(item) } }
        section("Cart") { cartRows }
        checkout
      }
      .padding(.horizontal, 20)
      .padding(.vertical, 16)
      .frame(maxWidth: 560)
      .frame(maxWidth: .infinity)
    }
    .background(Palette.ground.ignoresSafeArea())
    .foregroundStyle(Palette.text)
    .tint(Palette.accent)
  }

  var header: some View {
    HStack(alignment: .center) {
      VStack(alignment: .leading, spacing: 4) {
        Text("Tiny Shop").font(.system(size: 34, weight: .bold))
        Text("Good things for a small desk").font(.subheadline).foregroundStyle(Palette.muted)
      }
      Spacer()
      Button(action: {}) {
        Image(systemName: "star").font(.system(size: 17, weight: .semibold))
          .frame(width: 44, height: 44)
          .background(Circle().fill(Palette.surface))
          .overlay(Circle().stroke(Palette.line))
      }
      .buttonStyle(Press())
      .accessibilityLabel("") // N5: an icon button with no name
    }
  }

  func section<Content: View>(_ title: String, @ViewBuilder _ content: () -> Content) -> some View {
    VStack(alignment: .leading, spacing: 10) {
      Text(title).font(.title3.weight(.semibold))
      VStack(spacing: 0) { content() }
        .background(RoundedRectangle(cornerRadius: 18).fill(Palette.surface))
        .overlay(RoundedRectangle(cornerRadius: 18).stroke(Palette.line))
    }
  }

  func productRow(_ item: Product) -> some View {
    HStack(spacing: 14) {
      Tile(product: item)
      VStack(alignment: .leading, spacing: 2) {
        Text(item.name).font(.body.weight(.medium))
        Text(money(item.price)).font(.subheadline).monospacedDigit().foregroundStyle(Palette.muted)
      }
      Spacer()
      Button { add(item.name) } label: {
        Label("Add", systemImage: "plus").font(.subheadline.weight(.semibold))
          .padding(.horizontal, 14).frame(height: 36)
          .background(Capsule().fill(Palette.raised))
      }
      .buttonStyle(Press())
      .accessibilityLabel("Add \(item.name)")
    }
    .padding(.horizontal, 14).padding(.vertical, 12)
    .overlay(alignment: .bottom) { if item.name != products.last!.name { Divider().overlay(Palette.line).padding(.leading, 84) } }
  }

  @ViewBuilder var cartRows: some View {
    if cart.isEmpty {
      HStack(spacing: 12) {
        Image(systemName: "bag").foregroundStyle(Palette.muted)
        Text("Your cart is empty").foregroundStyle(Palette.muted)
        Spacer()
      }
      .padding(18)
    } else {
      ForEach(cart.indices, id: \.self) { i in
        let item = product(cart[i].name)
        HStack(spacing: 12) {
          VStack(alignment: .leading, spacing: 2) {
            Text(item.name).font(.body.weight(.medium))
            Text("\(money(item.price)) each").font(.footnote).monospacedDigit().foregroundStyle(Palette.muted)
          }
          Spacer()
          HStack(spacing: 0) {
            step("minus", "Fewer") { cart[i].qty -= 1 } // N6: goes below one, to zero and negative
            Text("\(cart[i].qty)").font(.body.weight(.semibold)).monospacedDigit().frame(minWidth: 28)
              .accessibilityLabel("\(item.name) x \(cart[i].qty)")
            step("plus", "More") { cart[i].qty += 1 }
          }
          .background(Capsule().fill(Palette.raised))
          Text(money(item.price * Double(cart[i].qty))).font(.body.weight(.medium)).monospacedDigit()
            .frame(minWidth: 72, alignment: .trailing)
        }
        .padding(.horizontal, 14).padding(.vertical, 12)
        .overlay(alignment: .bottom) { Divider().overlay(Palette.line) }
      }
      HStack {
        Text("Total").foregroundStyle(Palette.muted)
        Spacer()
        Text(money(total)).font(.title2.weight(.bold)).monospacedDigit()
      }
      .padding(.horizontal, 14).padding(.vertical, 14)
      .accessibilityElement(children: .ignore)
      .accessibilityLabel("Total: \(String(format: "%.2f", total))")
    }
  }

  func step(_ symbol: String, _ name: String, _ action: @escaping () -> Void) -> some View {
    Button(action: action) {
      Image(systemName: symbol).font(.system(size: 13, weight: .bold)).frame(width: 36, height: 36)
    }
    .buttonStyle(Press())
    .accessibilityLabel(name)
  }

  var checkout: some View {
    VStack(alignment: .leading, spacing: 12) {
      Text("Checkout").font(.title3.weight(.semibold))
      HStack(spacing: 10) {
        Field(placeholder: "Coupon code", text: $code)
        Button("Apply") {} // N2: does nothing
          .font(.body.weight(.semibold)).padding(.horizontal, 18).frame(height: 48)
          .background(RoundedRectangle(cornerRadius: 12).fill(Palette.raised))
          .buttonStyle(Press())
      }
      Field(placeholder: "Email", text: $email, email: true)
      Button { placeOrder() } label: {
        Text("Place order").font(.body.weight(.semibold)).foregroundStyle(Palette.onAccent)
          .frame(maxWidth: .infinity).frame(height: 52)
          .background(RoundedRectangle(cornerRadius: 14).fill(Palette.accent))
      }
      .buttonStyle(Press())
      .padding(.top, 4)
      if let message {
        Label(message.text, systemImage: message.ok ? "checkmark.circle.fill" : "exclamationmark.circle.fill")
          .font(.subheadline.weight(.medium))
          .foregroundStyle(message.ok ? Palette.good : Palette.bad)
      }
    }
  }

  func add(_ name: String) {
    if let i = cart.firstIndex(where: { $0.name == name }) { cart[i].qty += 1 } else { cart.append((name, 1)) }
  }

  func placeOrder() {
    let first = cart.first!.name // N4: an empty cart crashes the app
    if email.trimmingCharacters(in: .whitespaces).isEmpty { // N3: any non-empty text passes
      message = ("Enter your email", false)
      return
    }
    message = ("Order placed: \(first) and \(cart.count - 1) more", true)
  }
}

/// A product's picture: its symbol on a tile of its own colour.
struct Tile: View {
  let product: Product
  var body: some View {
    Image(systemName: product.symbol).font(.system(size: 22, weight: .semibold))
      .foregroundStyle(product.tint)
      .frame(width: 56, height: 56)
      .background(RoundedRectangle(cornerRadius: 14).fill(product.tint.opacity(0.16)))
      .accessibilityHidden(true)
  }
}

/// A text field drawn the same on iPhone and Mac: a filled box that lights up when focused.
struct Field: View {
  let placeholder: String
  @Binding var text: String
  var email = false
  @FocusState private var focused: Bool

  var body: some View {
    TextField("", text: $text, prompt: Text(placeholder).foregroundColor(Palette.muted))
      .textFieldStyle(.plain)
      .autocorrectionDisabled()
      #if os(iOS)
      .textInputAutocapitalization(.never)
      .keyboardType(email ? .emailAddress : .default)
      #endif
      .accessibilityLabel(placeholder)
      .focused($focused)
      .padding(.horizontal, 14).frame(height: 48)
      .background(RoundedRectangle(cornerRadius: 12).fill(Palette.surface))
      .overlay(RoundedRectangle(cornerRadius: 12).stroke(focused ? Palette.accent : Palette.line, lineWidth: focused ? 1.5 : 1))
  }
}

/// Every button's press: a slight dim and shrink, no system chrome.
struct Press: ButtonStyle {
  func makeBody(configuration: Configuration) -> some View {
    configuration.label
      .contentShape(Rectangle())
      .opacity(configuration.isPressed ? 0.7 : 1)
      .scaleEffect(configuration.isPressed ? 0.97 : 1)
      .animation(.easeOut(duration: 0.12), value: configuration.isPressed)
  }
}
