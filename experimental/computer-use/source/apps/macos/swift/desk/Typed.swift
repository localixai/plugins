// The field a text is typed in, as much of it as a text is put by: `Afar` is one of another app; a test has its own.
import CoreGraphics
import Foundation

@available(macOS 13, *)
protocol Typed: Sendable {
    /// All that stands in it.
    var text: String { get async }
    var selectedText: String { get async }
    /// By UTF-16 units; none, where the app does not say.
    var selected: NSRange? { get async }
    /// Nothing is typed in it.
    var blank: Bool { get async }
    /// The person's caret is in this field, and not in another of the app.
    var focused: Bool { get async }
    /// Where the field stands, from the top left of the main screen.
    var place: CGRect? { get async }
    /// The letters of a range all look alike, or the app has no word for how they look.
    func even(_ range: NSRange) async -> Bool
    func select(_ range: NSRange) async
}

@available(macOS 13, *)
extension Typed {
    /// `text` stands at `range`.
    func holds(_ text: String, at range: NSRange) async -> Bool {
        let all = await self.text as NSString
        return NSMaxRange(range) <= all.length && all.substring(with: range).plain == text.plain
    }
}

/// A field of another app, asked off the main thread.
@available(macOS 13, *)
struct Afar: Typed {
    let field: Field

    var text: String { get async { await off { field.text } } }
    var selectedText: String { get async { await off { field.selectedText } } }
    var selected: NSRange? { get async { await off { field.selected } } }
    var blank: Bool { get async { await off { field.blank } } }
    var focused: Bool { get async { await off { field.focused } } }
    var place: CGRect? { get async { await off { field.place } } }
    func even(_ range: NSRange) async -> Bool { await off { field.even(range) } }
    func select(_ range: NSRange) async { await off { field.select(range) } }
}

extension String {
    /// A page keeps a space beside its tags as one that does not break: to us they are one.
    var plain: String { replacingOccurrences(of: "\u{a0}", with: " ") }
}
