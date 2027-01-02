import AppKit

/// Why a text was not put in.
enum Untaken: Int32, Error {
    /// The text that was read stands there no more.
    case moved = 1
    /// The window shows another conversation.
    case another
    /// The caret is in another field.
    case elsewhere
    /// Something was selected since.
    case selected
    /// The app was behind another, and did not come to the front.
    case away
    /// The app did not take it.
    case untaken
    /// The caret is in nothing that takes a text.
    case nowhere
}
