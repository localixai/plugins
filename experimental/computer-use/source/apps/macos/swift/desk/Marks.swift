// The text of a web page by its markers: places in it, that a page hands out and takes back. All of a long page is told so in
// one trip, with what is scrolled away.
import ApplicationServices

@available(macOS 13, *)
struct Marks {
    let page: Node
    private let start, end: AXTextMarker

    /// None, where the page has no markers.
    init?(_ page: Node) {
        guard let start = Self.marker(page.value(kAXStartTextMarkerAttribute)),
              let end = Self.marker(page.value(kAXEndTextMarkerAttribute)) else { return nil }
        (self.page, self.start, self.end) = (page, start, end)
    }

    /// What is selected there, or where the caret is.
    var selected: AXTextMarkerRange? { Self.range(page.value(kAXSelectedTextMarkerRangeAttribute)) }

    var all: AXTextMarkerRange { AXTextMarkerRangeCreate(nil, start, end) }

    /// Where an element of the page stands in its text.
    func range(of node: Node) -> AXTextMarkerRange? {
        let name = "AXTextMarkerRangeForUIElement"
        return Self.range(page.value(name, for: node.raw)) ?? Self.range(node.value(name, for: node.raw))
    }

    func text(_ range: AXTextMarkerRange) -> String {
        let text = page.value(kAXStringForTextMarkerRangeParameterizedAttribute, for: range) as? String ?? ""
        // A picture or a button among the words is a sign of its own.
        return text.replacingOccurrences(of: "\u{fffc}", with: "")
    }

    func before(_ range: AXTextMarkerRange) -> String {
        text(AXTextMarkerRangeCreate(nil, start, AXTextMarkerRangeCopyStartMarker(range)))
    }

    func after(_ range: AXTextMarkerRange) -> String {
        text(AXTextMarkerRangeCreate(nil, AXTextMarkerRangeCopyEndMarker(range), end))
    }

    func frame(_ range: AXTextMarkerRange) -> CGRect? {
        Node.rect(page.value(kAXBoundsForTextMarkerRangeParameterizedAttribute, for: range))
    }

    private static func marker(_ value: CFTypeRef?) -> AXTextMarker? {
        guard let value, CFGetTypeID(value) == AXTextMarkerGetTypeID() else { return nil }
        return (value as! AXTextMarker)
    }

    private static func range(_ value: CFTypeRef?) -> AXTextMarkerRange? {
        guard let value, CFGetTypeID(value) == AXTextMarkerRangeGetTypeID() else { return nil }
        return (value as! AXTextMarkerRange)
    }
}
