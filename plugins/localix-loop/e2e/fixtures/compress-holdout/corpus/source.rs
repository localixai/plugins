//! The chat port over the Messages API: a request as the API takes it (`request.rs`), the reply
//! as a completion: its words, its calls, its signed thinking carried with the turn, and the usage
//! with what the prompt cache read and wrote.

use std::collections::HashSet;
use std::sync::{Mutex, PoisonError};

use contracts::catalog::Selection;
use contracts::chat::{Chat, ChatError, Completion, Ending, Request, ToolCall, Usage};
use contracts::tool::{Input, ToolSpec};
use serde_json::{Value, json};

use provider_kit::failure::ApiError;

use crate::client::Messages;
use crate::request::{BLOCKS, body, signature, signatures, words};

pub use crate::request::Thinking;

/// The beta the older models think between tool calls with, in budgeted (manual) thinking.
const INTERLEAVED: &str = "interleaved-thinking-2025-05-14";

/// A model `selection` names, over the Messages API `client` reaches, thinking as `thinking`
/// says it takes.
pub struct ChatModel {
    client: Messages,
    selection: Selection,
    thinking: Thinking,
    /// The thinking blocks the API refused as bound to a history that changed since (an elision,
    /// another set of tools), by signature: never sent again, so one change costs one request
    /// more, not one at every turn after it. Blocks written since stay valid and go back.
    forgotten: Mutex<HashSet<String>>,
}

impl ChatModel {
    pub fn new(client: Messages, selection: Selection, thinking: Thinking) -> Self {
        Self {
            client,
            selection,
            thinking,
            forgotten: Mutex::default(),
        }
    }

    /// The blocks never sent again, `more` among them from now on.
    fn forget(&self, more: Vec<String>) -> HashSet<String> {
        let mut forgotten = (self.forgotten.lock()).unwrap_or_else(PoisonError::into_inner);
        forgotten.extend(more);
        forgotten.clone()
    }
}

impl Chat for ChatModel {
    fn complete(&self, request: Request) -> Result<Completion, ChatError> {
        let selection = self.selection.or_at(request.effort);
        let model = &selection.model().id;
        let sent = |thinking: Option<Thinking>, forgotten: &HashSet<String>| {
            let body = body(&selection, thinking, &request, forgotten);
            let beta = (thinking == Some(Thinking::Budget)).then_some(INTERLEAVED);
            (self.client.post(&body, request.deadline, beta), body)
        };
        let answered = match sent(Some(self.thinking), &self.forget(vec![])) {
            // Earlier thinking is bound to the history it was written in: the turn is asked once
            // more without the blocks this request sent, which are not sent again. A budgeted
            // model in a tool loop wants its last turn to start with thinking: it is asked with
            // none this once.
            (Err(ApiError::Http(400, message)), refused) if unbound(&message) => {
                log::info!(
                    "{} refused earlier thinking, sent without it",
                    self.client.name
                );
                let forgotten = self.forget(signatures(&refused));
                let thinking = match self.thinking {
                    Thinking::Adaptive => Some(Thinking::Adaptive),
                    Thinking::Budget => None,
                };
                sent(thinking, &forgotten).0
            }
            (other, _) => other,
        };
        let (value, millis) = answered.map_err(|error| match error {
            ApiError::Invalid(message) => ChatError::Invalid(message),
            other @ (ApiError::Auth(_) | ApiError::Http(..) | ApiError::Network(_)) => {
                ChatError::Unavailable(format!("{} {other}", self.client.name))
            }
        })?;
        read(&value, model, millis, request.tools)
    }
}

/// Whether a refusal is of thinking blocks a changed history no longer matches.
fn unbound(message: &str) -> bool {
    message.contains("`thinking`") || message.contains("signature")
}

/// How a message ended, or why it is no answer.
fn ending(value: &Value) -> Result<Ending, ChatError> {
    match value["stop_reason"].as_str() {
        Some("max_tokens") => Ok(Ending::Cut),
        // Declined, even midway: what it wrote before is not an answer to keep.
        Some("refusal") => {
            let why = (value.pointer("/stop_details/explanation"))
                .and_then(Value::as_str)
                .unwrap_or("no reason given");
            Err(ChatError::Invalid(format!(
                "the model declined to answer: {why}"
            )))
        }
        Some("model_context_window_exceeded") => Err(ChatError::Invalid(
            "the conversation no longer fits the model's context window".into(),
        )),
        Some(_) => Ok(Ending::Whole),
        None => Err(ChatError::Invalid(
            "the reply ended before its message did".into(),
        )),
    }
}

/// The completion a message makes.
fn read(
    value: &Value,
    model: &str,
    millis: u64,
    tools: &[ToolSpec],
) -> Result<Completion, ChatError> {
    let content = (value["content"].as_array())
        .ok_or_else(|| ChatError::Invalid("no content in the message".into()))?;
    let ending = ending(value)?;
    let of = |kind: &'static str| content.iter().filter(move |block| block["type"] == kind);
    let thought: String = (of("thinking").filter_map(|block| block["thinking"].as_str()))
        .filter(|text| !text.trim().is_empty())
        .collect::<Vec<_>>()
        .join("\n");
    // The turn as written, with its signed thinking, for the next request to send back as it
    // came; a call's input is the conversation's to give then. A block the limit cut before its
    // signature is left out: unsigned, it would be refused.
    let layout: Vec<Value> = (content.iter())
        .filter_map(|block| match block["type"].as_str() {
            Some("tool_use") => Some(json!({"type": "tool_use", "id": block["id"]})),
            Some("text") => Some(json!({"type": "text", "text": block["text"]})),
            _ => signature(block).map(|_| block.clone()),
        })
        .collect();
    let signed = layout.iter().any(|block| signature(block).is_some());
    let mut calls: Vec<ToolCall> = of("tool_use")
        .map(|block| ToolCall {
            id: block["id"].as_str().unwrap_or_default().to_string(),
            name: block["name"].as_str().unwrap_or_default().to_string(),
            arguments: block["input"].clone(),
        })
        .collect();
    salvage(&mut calls, ending, tools);
    let tokens = |key: &str| value["usage"][key].as_u64().unwrap_or(0);
    let (read, written) = (
        tokens("cache_read_input_tokens"),
        tokens("cache_creation_input_tokens"),
    );
    let text = words(&layout);
    Ok(Completion {
        text: Some(text).filter(|text| !text.is_empty()),
        calls,
        carried: match signed {
            true => vec![json!({"model": model, BLOCKS: layout})],
            false => vec![],
        },
        thought: Some(thought).filter(|thought| !thought.is_empty()),
        usage: Usage {
            model: value["model"].as_str().unwrap_or(model).to_string(),
            cost: 0.0,
            millis,
            // The API counts apart what the cache read and wrote; the port counts them in.
            input_tokens: tokens("input_tokens") + read + written,
            cached_tokens: read,
            written_tokens: written,
            output_tokens: tokens("output_tokens"),
        },
        ending,
    })
}

/// Each call as the agent takes it: a patch's text out of its one argument. The last call of a
/// reply the limit cut off keeps what it wrote when its tool takes text (`apply_patch` writes the
/// files that are whole, B7); any other stays the raw text it is, and is not run.
fn salvage(calls: &mut [ToolCall], ending: Ending, tools: &[ToolSpec]) {
    let text_tool = |name: &str| {
        (tools.iter()).any(|spec| spec.name == name && matches!(spec.input, Input::Text(_)))
    };
    if ending == Ending::Cut
        && let Some(call) = calls.last_mut()
        && let Value::String(raw) = &call.arguments
        && text_tool(&call.name)
        && let Some(closed) = provider_kit::cut::closed(raw)
    {
        call.arguments = closed;
    }
    for call in calls.iter_mut() {
        if let Some(spec) = tools.iter().find(|spec| spec.name == call.name) {
            call.arguments = spec.input.from_function(call.arguments.take());
        }
    }
}

/// What of `kept`, a value a turn carried back, may go once the turn is old (the history's
/// `Shed`): its thinking blocks, as the API takes a turn without them but the last (which the
/// history never reaches); the turn's words and calls stay in their order. A value of another
/// provider's is not this one's to change.
pub fn shed(kept: &mut Value) -> bool {
    let Some(layout) = kept.get_mut(BLOCKS).and_then(Value::as_array_mut) else {
        return false;
    };
    let before = layout.len();
    layout.retain(|block| {
        !matches!(
            block["type"].as_str(),
            Some("thinking" | "redacted_thinking")
        )
    });
    layout.len() != before
}

#[cfg(test)]
#[path = "chat_tests.rs"]
mod tests;
//! The HTTP client to the Messages API at an address, with its key, over the kit's [`Http`]. One
//! agent keeps the connection alive across a run's requests.

use std::time::{Duration, Instant};

use provider_kit::App;
use provider_kit::failure::{ApiError, message_of, reported, said, transient};
use provider_kit::http::{Http, HttpError, Web};
use provider_kit::retry::{Attempt, PAUSE, Resend, after, retried};
use serde_json::Value;

/// The version of the API the requests are written for.
const VERSION: &str = "2023-06-01";
/// A long reply with high effort is slow.
const TIMEOUT: Duration = Duration::from_secs(600);
/// How long the stream may stay silent before it is given up: it sends a ping while the model
/// thinks, so a live one is not quiet this long; a connection a sleep or a network change left
/// dead is.
const IDLE: Duration = Duration::from_secs(300);

/// A client of the Messages API at one address.
pub struct Messages {
    http: Box<dyn Http>,
    key: String,
    base: String,
    /// Who it calls, for errors: `Anthropic`.
    pub(crate) name: String,
    /// The first pause before a request is asked again (C2: a test's is zero).
    pause: Duration,
}

impl Messages {
    /// The Messages API at `base` (the catalog's address, `…/v1`), called `name`, with `key`.
    pub fn new(base: &str, key: String, app: App, name: &str) -> Self {
        Self::over(Box::new(Web::new(app, TIMEOUT).idle(IDLE)), base, key, name)
    }

    pub(crate) fn over(http: Box<dyn Http>, base: &str, key: String, name: &str) -> Self {
        Self {
            http,
            key,
            base: base.trim_end_matches('/').to_string(),
            name: name.to_string(),
            pause: PAUSE,
        }
    }

    #[cfg(test)]
    pub(crate) fn unpaused(self) -> Self {
        Self {
            pause: Duration::ZERO,
            ..self
        }
    }

    /// POST `body` to `/messages`, with the `beta` it needs, asked again on an answer a moment's
    /// wait may mend; the message it answered and how long it took. One that went out unanswered
    /// is never sent again: a reply being written is billed, and asking again would pay for it
    /// twice.
    pub(crate) fn post(
        &self,
        body: &Value,
        deadline: Option<Instant>,
        beta: Option<&str>,
    ) -> Result<(Value, u64), ApiError> {
        let started = Instant::now();
        let url = format!("{}/messages", self.base);
        let mut headers = vec![
            ("x-api-key", self.key.as_str()),
            ("anthropic-version", VERSION),
            ("content-type", "application/json"),
        ];
        headers.extend(beta.map(|beta| ("anthropic-beta", beta)));
        let body = body.to_string();
        retried(self.pause, deadline, Resend::Never, || {
            let (status, text, asked) = match self.http.post(&url, &headers, &body, deadline) {
                // With the wait a rate limit or an overload asks for.
                Ok(reply) => {
                    let asked = after(reply.header("retry-after"));
                    (reply.status, reply.body, asked)
                }
                Err(HttpError::Unanswered(why)) => {
                    return Attempt::Unanswered(ApiError::Network(why));
                }
                Err(HttpError::Unsent(why)) => return Attempt::Again(ApiError::Network(why)),
            };
            let parsed: Option<Value> =
                (serde_json::from_str(&text).ok()).or_else(|| crate::stream::assembled(&text));
            let failed = |code: u16, message: String| {
                let error = ApiError::Http(code, message);
                match (transient(code), asked) {
                    (true, Some(wait)) => Attempt::After(error, wait),
                    (true, None) => Attempt::Again(error),
                    (false, _) => Attempt::Done(Err(error)),
                }
            };
            if status == 200 {
                // An error the stream reported midway: one after its first words was billed.
                if let Some(error) = parsed.as_ref().and_then(reported) {
                    let code = overloaded(error);
                    let written = parsed.as_ref().and_then(|value| value.get("written"));
                    if written == Some(&Value::Bool(true)) {
                        return Attempt::Unanswered(ApiError::Http(code, message_of(error)));
                    }
                    return failed(code, message_of(error));
                }
                let millis = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
                return Attempt::Done(
                    (parsed.map(|value| (value, millis)))
                        .ok_or_else(|| ApiError::Invalid("not JSON".into())),
                );
            }
            let message = said(parsed.as_ref(), &text);
            // 403 is a permission the key lacks for this request, not a key refused.
            match status {
                401 => Attempt::Done(Err(ApiError::Auth(message))),
                _ => failed(status, message),
            }
        })
    }
}

/// The status an error inside a stream stands for: an overloaded host as its own 529, anything
/// else as a failure of the host.
fn overloaded(error: &Value) -> u16 {
    match error.get("type").and_then(Value::as_str) {
        Some("overloaded_error") => 529,
        Some("rate_limit_error") => 429,
        _ => 500,
    }
}

#[cfg(test)]
#[path = "client_tests.rs"]
mod tests;
//! A model provider over the Messages API: Anthropic's models, and any host that speaks it at the
//! address the catalog gives. Its own wire, not chat completions: Anthropic's OpenAI-compatible
//! endpoint caches no prompt and ignores the level, so a long conversation there pays its whole
//! history again at every turn. Here the request marks where its prompt cache ends
//! ([`request`]), sends the level and the thinking the model takes, and carries the model's signed
//! thinking back with its turn. The reply is streamed and put back together ([`stream`]), so a
//! call the output limit cut off keeps what it wrote (B7). It knows nothing of the app that uses
//! it beyond the [`provider_kit::App`] it is given.

pub mod chat;
pub mod client;
mod request;
mod stream;

#[cfg(test)]
mod testing;
//! A request's body in the Messages API's shape: the system prompt apart, the conversation as
//! user and assistant turns of content blocks, the tools, the level and the thinking, and the
//! marks that say where the prompt cache ends.

use std::collections::HashSet;

use contracts::catalog::{Effort, Selection};
use contracts::chat::{Calling, Message, Request, ToolCall};
use contracts::tool::{Image, ToolSpec};
use serde_json::{Value, json};

/// The most a reply may write, in tokens, or the model's own limit when it is smaller: room for
/// its thinking and the files it writes after it, at every level. At 32k a reply that thought long
/// was cut before its first call and was lost whole, some 150 s of a small model's writing.
const MAX_OUTPUT: u64 = 64_000;
/// Where `carried` keeps this wire's turn as the model wrote it: its signed thinking, its words
/// and its calls in their order. Another provider's has no such field.
pub(crate) const BLOCKS: &str = "anthropic";

/// How the model is told to think, as the catalog says it takes it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Thinking {
    /// It decides how much to think, at the level sent (`effort`): the current models.
    Adaptive,
    /// It thinks up to a number of tokens the level stands for: the older ones.
    Budget,
}

/// The body for `request` to the model `selection` names, streamed: it thinks as `thinking` says
/// (`None`: no thinking asked for), and the earlier thinking blocks `forgotten` names (by their
/// signature) stay out.
pub(crate) fn body(
    selection: &Selection,
    thinking: Option<Thinking>,
    request: &Request,
    forgotten: &HashSet<String>,
) -> Value {
    let model = &selection.model().id;
    let limit = match selection.model().output {
        0 => MAX_OUTPUT,
        own => own.min(MAX_OUTPUT),
    };
    let (system, mut messages) = conversation(request, model, forgotten);
    marked(&mut messages);
    let mut body = json!({"model": model, "max_tokens": limit, "stream": true});
    if let Some(system) = system {
        // The tools come before it in the prompt: one mark here caches both.
        body["system"] = json!([{"type": "text", "text": system, "cache_control": ephemeral()}]);
    }
    body["messages"] = Value::Array(messages);
    if !request.tools.is_empty() {
        body["tools"] = request.tools.iter().map(tool).collect();
        // The current models refuse a forced call: the request that wants one asks for it in
        // its last message, and `auto` keeps the messages' cache, which a changed choice drops.
        body["tool_choice"] = match request.calling {
            Calling::Any | Calling::Only(_) => json!({"type": "auto"}),
            Calling::Nothing => json!({"type": "none"}),
        };
    }
    if let Some(thinking) = thinking
        && !selection.model().efforts.is_empty()
    {
        think(&mut body, thinking, selection.effort(), limit);
    }
    body
}

/// The signature of each thinking block `body` sends: what a refusal of them names.
pub(crate) fn signatures(body: &Value) -> Vec<String> {
    let turns = body["messages"].as_array().into_iter().flatten();
    let blocks = turns.flat_map(|turn| turn["content"].as_array().into_iter().flatten());
    blocks.filter_map(signature).map(str::to_string).collect()
}

/// What a thinking block is known by: its signature, or a redacted one's sealed data.
pub(crate) fn signature(block: &Value) -> Option<&str> {
    match block["type"].as_str() {
        Some("thinking") => block["signature"].as_str(),
        Some("redacted_thinking") => block["data"].as_str(),
        _ => None,
    }
    .filter(|known| !known.is_empty())
}

/// The level as the model takes it: the effort it decides its thinking by, or a budget of tokens.
fn think(body: &mut Value, thinking: Thinking, effort: Effort, limit: u64) {
    let budget = match effort {
        Effort::Off => {
            if thinking == Thinking::Adaptive {
                body["thinking"] = json!({"type": "disabled"});
            }
            return;
        }
        Effort::Minimal | Effort::Low => 2_048,
        Effort::Medium => 8_192,
        Effort::High | Effort::XHigh | Effort::Max | Effort::Ultra => 16_384,
    };
    match thinking {
        Thinking::Adaptive => {
            body["thinking"] = json!({"type": "adaptive"});
            body["output_config"] = json!({"effort": effort.wire_name()});
        }
        Thinking::Budget => {
            let budget = budget.min(limit / 2);
            body["thinking"] = json!({"type": "enabled", "budget_tokens": budget});
        }
    }
}

/// The system prompt, and the rest as alternating turns: a call's results and a picture after
/// them are one user turn, as the API wants a call's results right after it.
fn conversation(
    request: &Request,
    model: &str,
    forgotten: &HashSet<String>,
) -> (Option<String>, Vec<Value>) {
    let mut system = None;
    let mut turns: Vec<Value> = Vec::new();
    for (at, message) in request.conversation.iter().enumerate() {
        let (role, blocks) = match message {
            Message::System(text) if at == 0 => {
                system = Some(text.clone());
                continue;
            }
            Message::System(text) | Message::User(text) => ("user", vec![text_block(text)]),
            Message::Image { caption, image } => ("user", picture(caption, image)),
            Message::ToolResult {
                id,
                content,
                failed,
            } => {
                let content = if content.is_empty() {
                    "(no output)"
                } else {
                    content
                };
                let result = json!({"type": "tool_result", "tool_use_id": id,
                    "content": content, "is_error": failed});
                ("user", vec![result])
            }
            Message::Assistant {
                text,
                calls,
                carried,
            } => (
                "assistant",
                said(
                    text.as_deref(),
                    calls,
                    carried,
                    model,
                    forgotten,
                    request.tools,
                ),
            ),
        };
        if blocks.is_empty() {
            continue;
        }
        match turns.last_mut() {
            Some(last) if last["role"] == role => {
                if let Some(content) = last["content"].as_array_mut() {
                    content.extend(blocks);
                }
            }
            _ => turns.push(json!({"role": role, "content": blocks})),
        }
    }
    (system, turns)
}

/// An assistant turn's blocks: as the model wrote them (its signed thinking, its words and its
/// calls in their order, which the API checks thinking against), its calls as the conversation
/// holds them now; else, for another model's turn or words changed since, its words, then its
/// calls.
fn said(
    text: Option<&str>,
    calls: &[ToolCall],
    carried: &[Value],
    model: &str,
    forgotten: &HashSet<String>,
    tools: &[ToolSpec],
) -> Vec<Value> {
    let call_block = |call: &ToolCall| {
        // A patch's text goes back in the one argument it was offered with; a call cut off and
        // never run has no object to give, and goes back empty.
        let input = match tools.iter().find(|spec| spec.name == call.name) {
            Some(spec) => spec.input.to_function(&call.arguments),
            None => call.arguments.clone(),
        };
        let input = if input.is_object() { input } else { json!({}) };
        json!({"type": "tool_use", "id": call.id, "name": call.name, "input": input})
    };
    let mut blocks: Vec<Value> = Vec::new();
    let written = (carried.iter())
        .find(|kept| kept["model"] == model)
        .and_then(|kept| kept[BLOCKS].as_array())
        .filter(|layout| words(layout) == text.unwrap_or_default());
    let mut placed = HashSet::new();
    for block in written.into_iter().flatten() {
        match block["type"].as_str() {
            Some("tool_use") => {
                let id = block["id"].as_str().unwrap_or_default();
                if let Some(call) = calls.iter().find(|call| call.id == id) {
                    blocks.push(call_block(call));
                    placed.insert(id);
                }
            }
            Some("text") => blocks.push(block.clone()),
            _ => {
                if signature(block).is_some_and(|known| !forgotten.contains(known)) {
                    blocks.push(block.clone());
                }
            }
        }
    }
    if written.is_none()
        && let Some(text) = text.filter(|text| !text.trim().is_empty())
    {
        blocks.push(text_block(text));
    }
    for call in calls
        .iter()
        .filter(|call| !placed.contains(call.id.as_str()))
    {
        blocks.push(call_block(call));
    }
    blocks
}

/// A turn's words as the completion gives them: its text blocks, joined.
pub(crate) fn words(blocks: &[Value]) -> String {
    let texts = blocks.iter().filter(|block| block["type"] == "text");
    let texts: Vec<&str> = texts.filter_map(|block| block["text"].as_str()).collect();
    texts.join("\n").trim().to_string()
}

/// A mark: the prompt up to here is written to the cache, or read from it.
fn ephemeral() -> Value {
    json!({"type": "ephemeral"})
}

fn text_block(text: &str) -> Value {
    let text = if text.is_empty() { "(empty)" } else { text };
    json!({"type": "text", "text": text})
}

fn picture(caption: &str, image: &Image) -> Vec<Value> {
    vec![
        text_block(caption),
        json!({"type": "image", "source": {"type": "base64",
            "media_type": image.media_type, "data": image.data}}),
    ]
}

/// A tool as the API takes it. Its input is streamed as the model writes it
/// (`eager_input_streaming`): else the API holds a string back until it is whole, and a call the
/// output limit cut arrives empty, with nothing of it to carry out (B7).
fn tool(spec: &ToolSpec) -> Value {
    json!({"name": spec.name, "description": spec.description,
        "input_schema": spec.input.schema(), "eager_input_streaming": true})
}

/// The cache's marks, past the system prompt's: the first message (the context, the same for
/// every task in a workspace), the end of the user turn the previous request ended with (where
/// its prompt was written: read back whole however many blocks the turns since added) and the end
/// of the last turn (written for the next). Four marks at most, the system prompt's among them.
fn marked(turns: &mut [Value]) {
    let mark = |turn: Option<&mut Value>, first: bool| {
        let content = turn.and_then(|turn| turn["content"].as_array_mut());
        let block = match first {
            true => content.and_then(|content| content.first_mut()),
            false => content.and_then(|content| content.last_mut()),
        };
        if let Some(block) = block {
            block["cache_control"] = ephemeral();
        }
    };
    let Some(last) = turns.len().checked_sub(1) else {
        return;
    };
    let before = (0..last)
        .rev()
        .skip_while(|at| turns[*at]["role"] != "assistant")
        .find(|at| turns[*at]["role"] == "user");
    mark(turns.first_mut(), true);
    if let Some(before) = before {
        mark(turns.get_mut(before), false);
    }
    mark(turns.get_mut(last), false);
}

#[cfg(test)]
#[path = "request_tests.rs"]
mod tests;
//! A streamed message (`stream: true`), put back together as the message the API sends whole:
//! each content block from its start and deltas, the stop reason and the usage. Streamed, a reply
//! the output limit cut off keeps what its last call wrote: the call's input stays the text it is
//! when it does not parse, for the tool that can tell what of it is whole (B7).

use serde_json::{Map, Value, json};

/// The message `body`'s events make, as one sent whole; `None` when it holds no event (it is not
/// a stream). An error the host reports midway is the answer: `{"error": …}`, with
/// `"written": true` when words or calls came before it (they were billed).
pub(crate) fn assembled(body: &str) -> Option<Value> {
    let mut events = provider_kit::sse::events(body).peekable();
    events.peek()?;
    let mut whole = Whole::default();
    for mut event in events {
        if event["type"] == "error" {
            let error = event["error"].take();
            return Some(match whole.blocks.is_empty() {
                true => json!({ "error": error }),
                false => json!({ "error": error, "written": true }),
            });
        }
        whole.take(&mut event);
    }
    Some(whole.message())
}

/// What the events said so far.
#[derive(Default)]
struct Whole {
    model: Value,
    usage: Map<String, Value>,
    stop: Value,
    /// Each block as it started, its deltas added: a call's input as the text that came.
    blocks: Vec<(Value, String)>,
}

impl Whole {
    fn take(&mut self, event: &mut Value) {
        match event["type"].as_str() {
            Some("message_start") => {
                self.model = event["message"]["model"].take();
                self.add_usage(&event["message"]["usage"]);
            }
            Some("content_block_start") => {
                self.blocks
                    .push((event["content_block"].take(), String::new()));
            }
            Some("content_block_delta") => self.delta(&event["delta"]),
            Some("message_delta") => {
                self.stop = event["delta"]["stop_reason"].take();
                self.add_usage(&event["usage"]);
            }
            // `ping`, `content_block_stop`, `message_stop` and kinds added later say nothing new.
            _ => {}
        }
    }

    /// A delta adds to the block the stream is writing, the last one started.
    fn delta(&mut self, delta: &Value) {
        let Some((block, input)) = self.blocks.last_mut() else {
            return;
        };
        let text = |key: &str| delta[key].as_str().unwrap_or_default();
        match delta["type"].as_str() {
            Some("text_delta") => append(&mut block["text"], text("text")),
            Some("thinking_delta") => append(&mut block["thinking"], text("thinking")),
            Some("signature_delta") => append(&mut block["signature"], text("signature")),
            Some("input_json_delta") => input.push_str(text("partial_json")),
            _ => {}
        }
    }

    /// Later counts stand for the same fields: the last delta's output is the whole output.
    fn add_usage(&mut self, usage: &Value) {
        if let Some(fields) = usage.as_object() {
            for (key, value) in fields.iter().filter(|(_, value)| !value.is_null()) {
                self.usage.insert(key.clone(), value.clone());
            }
        }
    }

    fn message(self) -> Value {
        let content: Vec<Value> = (self.blocks.into_iter())
            .map(|(mut block, input)| {
                if block["type"] == "tool_use" && !input.is_empty() {
                    // Input that does not parse is a call the limit cut off: kept as its text.
                    block["input"] = serde_json::from_str(&input).unwrap_or(Value::String(input));
                }
                block
            })
            .collect();
        json!({
            "model": self.model,
            "content": content,
            "stop_reason": self.stop,
            "usage": self.usage,
        })
    }
}

/// `more` after the text in `field`; a field with no text yet (absent, `null`) starts with it.
fn append(field: &mut Value, more: &str) {
    if let Value::String(text) = field {
        text.push_str(more);
    } else {
        *field = Value::String(more.to_string());
    }
}

#[cfg(test)]
#[path = "stream_tests.rs"]
mod tests;
//! The prompt cache's key, for an API that routes requests by one (OpenAI's `prompt_cache_key`):
//! a hash of what a session's requests all start with, so they go to where that start is cached.

use std::hash::{DefaultHasher, Hash, Hasher};

/// `llx-` and a hash of `parts` in order: the same parts give the same key in every process.
pub fn key<S: AsRef<str>>(parts: impl IntoIterator<Item = S>) -> String {
    let mut hasher = DefaultHasher::new();
    for part in parts {
        part.as_ref().hash(&mut hasher);
    }
    format!("llx-{:016x}", hasher.finish())
}

#[cfg(test)]
#[path = "cache_tests.rs"]
mod tests;
//! A call the output limit cut off. Streamed, it arrives with what it wrote: JSON arguments that
//! stop midway. What a text tool's call wrote is kept as the text it is (B7).

use serde_json::Value;

/// Parses tried: the text as it came, then with its last escape left out, twice at most (half a
/// pair of surrogates is two escapes).
const TRIES: usize = 3;

/// `raw` with the string it stops in closed, then every object and array still open; `None` when
/// it does not stop inside a string, or is not JSON even then. An escape the cut fell in (`\`,
/// `\u12`, half a surrogate pair) is left out: its character was not written whole.
pub fn closed(raw: &str) -> Option<Value> {
    let mut open = Vec::new();
    let (mut in_string, mut escaped) = (false, false);
    for c in raw.chars() {
        match (in_string, escaped, c) {
            (true, true, _) => escaped = false,
            (true, false, '\\') => escaped = true,
            (true, false, '"') => in_string = false,
            (false, _, '"') => in_string = true,
            (false, _, '{') => open.push('}'),
            (false, _, '[') => open.push(']'),
            (false, _, '}' | ']') => {
                open.pop();
            }
            _ => {}
        }
    }
    if !in_string {
        return None;
    }
    let ends: String = std::iter::once('"')
        .chain(open.iter().rev().copied())
        .collect();
    let mut text = raw;
    for _ in 0..TRIES {
        if let Ok(value) = serde_json::from_str(&format!("{text}{ends}")) {
            return Some(value);
        }
        text = text.get(..text.rfind('\\')?)?;
    }
    None
}

#[cfg(test)]
#[path = "cut_tests.rs"]
mod tests;
//! A host's failure as the providers that speak JSON over HTTP report it: why there is no
//! answer ([`ApiError`]), whether a wait may mend a status, and what an error in a reply says.

use std::fmt;

use serde_json::Value;

use crate::retry::TRANSIENT;

/// Why a request to a host came to no answer.
#[derive(Debug, PartialEq, Eq)]
pub enum ApiError {
    /// The key was refused: `/login` again, or fix the key's variable.
    Auth(String),
    /// The host or the model answered with an error.
    Http(u16, String),
    /// No answer: offline, DNS, timeout.
    Network(String),
    /// An answer that does not have the expected shape.
    Invalid(String),
}

impl fmt::Display for ApiError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Self::Auth(message) => write!(
                f,
                "refused the key: {message}; type /login, or check the key's variable"
            ),
            Self::Http(status, message) => write!(f, "answered {status}: {message}"),
            Self::Network(message) => write!(f, "unreachable: {message}"),
            Self::Invalid(message) => write!(f, "unexpected answer: {message}"),
        }
    }
}

/// Whether a wait may mend `status` from a host called with a key: a 429 is a rate limit of a
/// moment, as are the statuses every host means so.
#[must_use]
pub fn transient(status: u16) -> bool {
    status == 429 || TRANSIENT.contains(&status)
}

/// Whether a failure's `message` says the account has nothing left to spend: hosts answer it
/// with a rate limit's 429 (Moonshot, Z.AI, OpenAI's `insufficient_quota`), and no wait mends it.
#[must_use]
pub fn spent(message: &str) -> bool {
    let message = message.to_ascii_lowercase();
    [
        "insufficient balance",
        "insufficient_quota",
        "recharge",
        "exceeded your current quota",
    ]
    .iter()
    .any(|said| message.contains(said))
}

/// The error a reply reports, where it reports one: an `error` that is `null` is none, as a
/// compatible host may send it beside a completion that went well.
#[must_use]
pub fn reported(reply: &Value) -> Option<&Value> {
    reply.get("error").filter(|error| !error.is_null())
}

/// What `error` says, its first 400 characters.
#[must_use]
pub fn message_of(error: &Value) -> String {
    let message = error
        .get("message")
        .and_then(Value::as_str)
        .unwrap_or("no message");
    message.chars().take(400).collect()
}

/// What a failed answer says: the message of the error it reports, else the start of its body.
#[must_use]
pub fn said(parsed: Option<&Value>, body: &str) -> String {
    parsed
        .and_then(reported)
        .map_or_else(|| body.chars().take(300).collect(), message_of)
}

#[cfg(test)]
#[path = "failure_tests.rs"]
mod tests;
//! HTTP as the providers use it: a POST of a body with headers, answered with a status and the
//! whole body. Behind [`Http`], so a provider's requests are tested with a fake and no network;
//! a GET ([`Web::get`]) for the catalog, read the same way.

use std::time::{Duration, Instant};

use crate::App;

/// What a server answered: its status, its headers (names in lower case) and its body.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Reply {
    pub status: u16,
    pub headers: Vec<(String, String)>,
    pub body: String,
}

impl Reply {
    /// The value of the header `name`, in any case.
    #[must_use]
    pub fn header(&self, name: &str) -> Option<&str> {
        (self.headers.iter())
            .find(|(key, _)| key.eq_ignore_ascii_case(name))
            .map(|(_, value)| value.as_str())
    }
}

/// How a provider's requests go out: [`Web`], or a test's fake.
pub trait Http: Send + Sync {
    /// POST `body` to `address` with `headers`; `Err` when no whole answer came. Not waited for
    /// past `deadline`, when there is one.
    fn post(
        &self,
        address: &str,
        headers: &[(&str, &str)],
        body: &str,
        deadline: Option<Instant>,
    ) -> Result<Reply, HttpError>;
}

/// Why no answer came, as a caller acts on it: whether the request may be sent again.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum HttpError {
    /// It did not get through (offline, no such host, refused): sending it again is safe.
    Unsent(String),
    /// It went out and no whole answer came back (the time ran out, the connection broke, the
    /// answer was cut short or too long): the server may have acted on it, and billed it.
    Unanswered(String),
}

impl std::fmt::Display for HttpError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::Unsent(why) | Self::Unanswered(why) => f.write_str(why),
        }
    }
}

impl std::error::Error for HttpError {}

/// Why a request is not sent once its deadline has passed.
const OUT_OF_TIME: &str = "the time limit ran out before the request";

/// The longest body read: a long streamed reply is a few megabytes at most.
const BODY_LIMIT: u64 = 64 << 20;

/// An agent on the OS's own TLS and trust store (Security.framework on macOS, OpenSSL on Linux): no
/// bundled TLS stack or root certificates in the binary, and corporate roots work. Statuses are
/// answers, not errors. One agent keeps its connections alive across requests.
fn agent(app: App, timeout: Duration) -> ureq::Agent {
    let config = ureq::Agent::config_builder()
        .http_status_as_error(false)
        .timeout_connect(Some(Duration::from_secs(10)))
        .timeout_global(Some(timeout))
        .user_agent(format!("{}/{}", app.slug, app.version))
        .tls_config(
            ureq::tls::TlsConfig::builder()
                .provider(ureq::tls::TlsProvider::NativeTls)
                .root_certs(ureq::tls::RootCerts::PlatformVerifier)
                .build(),
        )
        .build();
    ureq::Agent::new_with_config(config)
}

/// [`Http`] over the network: one agent, its connections kept alive across requests.
pub struct Web {
    agent: ureq::Agent,
    timeout: Duration,
    /// The longest silence a streamed answer may keep before it is given up; `None`: no limit.
    idle: Option<Duration>,
}

impl Web {
    /// Each request given `timeout` whole, from its connection to the end of its answer.
    pub fn new(app: App, timeout: Duration) -> Self {
        Self {
            agent: agent(app, timeout),
            timeout,
            idle: None,
        }
    }

    /// The same client, giving up an answer that sends nothing for `idle`: a stream whose
    /// connection died (a laptop slept through it) ends there, not at the whole timeout. Only for
    /// a streamed answer: one sent whole is silent until it is ready.
    #[must_use]
    pub fn idle(mut self, idle: Duration) -> Self {
        self.idle = Some(idle);
        self
    }

    /// GET `address` with `headers`, given the client's whole timeout; `Err` as for a POST. Its
    /// answer is sent whole (the catalog): no silence limit.
    pub fn get(&self, address: &str, headers: &[(&str, &str)]) -> Result<Reply, HttpError> {
        let request = (headers.iter()).fold(self.agent.get(address), |request, (name, value)| {
            request.header(*name, *value)
        });
        reply(request.call().map_err(|error| sent_or_not(&error))?)
    }
}

impl Http for Web {
    fn post(
        &self,
        address: &str,
        headers: &[(&str, &str)],
        body: &str,
        deadline: Option<Instant>,
    ) -> Result<Reply, HttpError> {
        // The time left, capped by the client's own limit, is this request's: ureq takes a
        // per-request `config().timeout_global(..)`, so the agent and its connections are kept.
        let timeout = match deadline {
            None => self.timeout,
            Some(at) => {
                let left = at.saturating_duration_since(Instant::now());
                if left.is_zero() {
                    return Err(HttpError::Unsent(OUT_OF_TIME.into()));
                }
                left.min(self.timeout)
            }
        };
        let request = (headers.iter()).fold(self.agent.post(address), |request, (name, value)| {
            request.header(*name, *value)
        });
        let request = (request.config())
            .timeout_global(Some(timeout))
            .timeout_per_read(self.idle)
            .build();
        reply(request.send(body).map_err(|error| sent_or_not(&error))?)
    }
}

/// A response read whole: its status, its headers (names in lower case), its body up to
/// [`BODY_LIMIT`].
fn reply(mut response: ureq::http::Response<ureq::Body>) -> Result<Reply, HttpError> {
    let status = response.status().as_u16();
    let headers = (response.headers().iter())
        .filter_map(|(name, value)| {
            let value = value.to_str().ok()?;
            Some((name.as_str().to_ascii_lowercase(), value.to_string()))
        })
        .collect();
    let body = (response.body_mut().with_config().limit(BODY_LIMIT))
        .read_to_string()
        .map_err(|error| HttpError::Unanswered(format!("the answer was not read: {error}")))?;
    Ok(Reply {
        status,
        headers,
        body,
    })
}

/// Whether a failed send left the request unsent: it failed before a byte went out (no such host,
/// refused, a failed handshake, a connect that timed out), else it may have been acted on.
fn sent_or_not(error: &ureq::Error) -> HttpError {
    use std::io::ErrorKind::{
        AddrNotAvailable, ConnectionRefused, HostUnreachable, NetworkUnreachable,
    };
    use ureq::{Error, Timeout};
    // Any other failure came after the request was written.
    let before = matches!(
        error,
        Error::HostNotFound
            | Error::ConnectionFailed
            | Error::BadUri(_)
            | Error::Http(_)
            | Error::Tls(_)
            | Error::NativeTls(_)
            | Error::Timeout(Timeout::Connect | Timeout::Resolve)
    ) || matches!(error, Error::Io(io) if matches!(
        io.kind(),
        ConnectionRefused | AddrNotAvailable | HostUnreachable | NetworkUnreachable
    ));
    if before {
        HttpError::Unsent(error.to_string())
    } else {
        HttpError::Unanswered(error.to_string())
    }
}

/// `pairs` as an `application/x-www-form-urlencoded` body.
pub fn form(pairs: &[(&str, &str)]) -> String {
    pairs
        .iter()
        .map(|(key, value)| format!("{}={}", encode(key), encode(value)))
        .collect::<Vec<_>>()
        .join("&")
}

/// `text` percent-encoded for a query or a form: only unreserved characters stay as they are.
pub fn encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// `text` with its percent escapes (and `+` as a space) decoded.
fn decode(text: &str) -> String {
    let bytes = text.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut at = 0;
    while at < bytes.len() {
        // Two hex digits, checked as such: `from_str_radix` would also take a sign (`%+1`).
        let escaped = (bytes.get(at + 1..at + 3))
            .filter(|hex| hex.iter().all(u8::is_ascii_hexdigit))
            .and_then(|hex| u8::from_str_radix(std::str::from_utf8(hex).ok()?, 16).ok());
        match (bytes[at], escaped) {
            (b'%', Some(byte)) => {
                out.push(byte);
                at += 3;
                continue;
            }
            (b'+', _) => out.push(b' '),
            (byte, _) => out.push(byte),
        }
        at += 1;
    }
    String::from_utf8_lossy(&out).into_owned()
}

/// The value of `key` in the query of `target` (a path or a whole address), decoded.
pub fn query_value(target: &str, key: &str) -> Option<String> {
    let (_, query) = target.split_once('?')?;
    let query = query.split('#').next().unwrap_or(query);
    query.split('&').find_map(|pair| {
        let (name, value) = pair.split_once('=').unwrap_or((pair, ""));
        (name == key).then(|| decode(value))
    })
}

#[cfg(test)]
#[path = "http_tests.rs"]
mod tests;
//! What the model providers share, so a new provider is mostly its wire format: an HTTP client on
//! the OS's own TLS ([`http`]), the pieces of an OAuth sign-in ([`oauth`], [`loopback`] and its
//! pages), private credential files ([`store`]), server-sent events ([`sse`]), a call the output
//! limit cut off ([`cut`]), when a request is asked again ([`retry`]), a host's failure
//! ([`failure`]) and the prompt cache's key ([`cache`]). It implements no port and knows no provider.

pub mod cache;
pub mod cut;
pub mod failure;
pub mod http;
pub mod loopback;
pub mod oauth;
mod page;
pub mod retry;
pub mod sse;
pub mod store;

/// The app calling a provider: how it is named in requests and on the sign-in page, and the
/// folder its credentials are saved in.
#[derive(Debug, Clone, Copy)]
pub struct App {
    /// "llx": attribution and the sign-in page.
    pub name: &'static str,
    /// "llx": the user agent and the config folder.
    pub slug: &'static str,
    pub version: &'static str,
    /// The app's home page: OpenRouter's attribution names it beside `name`.
    pub site: &'static str,
}
//! The local server a browser sign-in comes back to: it waits on 127.0.0.1 for the redirect,
//! checks its route and `state`, answers the browser with a page and hands the code over. A
//! fixed port another sign-in still holds is asked to give way through its `/cancel` route, and
//! this one gives way the same way.

use std::io::{BufRead, BufReader, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{self, Receiver, SyncSender};
use std::time::Duration;

use crate::http::query_value;
use crate::page;

const CANCEL: &str = "/cancel";
const ATTEMPTS: u32 = 10;
/// How long a connection may take to say what it asks before the next one is served.
const QUIET: Duration = Duration::from_secs(2);

/// Where and how to listen.
#[derive(Debug, Clone, Copy)]
pub struct Listen<'a> {
    /// The ports to try in order; `0` takes any free one.
    pub ports: &'a [u16],
    /// The callback's route.
    pub path: &'a str,
    /// The `state` the redirect must carry, when the provider sends one back.
    pub state: Option<&'a str>,
    /// The provider signed in to, named on the pages.
    pub provider: &'a str,
    /// The app signing in, named on the success page.
    pub app: &'a str,
}

/// A server waiting for one redirect.
pub struct Callback {
    redirect: String,
    codes: Receiver<Result<String, String>>,
    stop: Arc<AtomicBool>,
    port: u16,
}

impl Callback {
    /// The address the provider is told to redirect to.
    pub fn redirect(&self) -> &str {
        &self.redirect
    }

    /// The code the browser came back with, or why it brought none; `None` while it has not.
    pub fn wait(&self, timeout: Duration) -> Option<Result<String, String>> {
        self.codes.recv_timeout(timeout).ok()
    }
}

impl Drop for Callback {
    fn drop(&mut self) {
        self.stop.store(true, Ordering::SeqCst);
        // Wake the accept the thread is blocked in, so it sees the flag and ends.
        let _ = TcpStream::connect(("127.0.0.1", self.port));
    }
}

/// Wait for one redirect, on a thread of its own, at the first of `spec.ports` it can take (one
/// another sign-in holds is asked to give way).
pub fn listen(spec: Listen) -> Result<Callback, String> {
    listening_with(spec, QUIET)
}

/// [`listen`], a connection given `quiet` to say what it asks (C2: a test's is short).
fn listening_with(spec: Listen, quiet: Duration) -> Result<Callback, String> {
    let listener = bind(spec.ports)?;
    let port = listener.local_addr().map_err(|e| e.to_string())?.port();
    // One redirect, one send: the server ends after it.
    let (sender, codes) = mpsc::sync_channel(1);
    let stop = Arc::new(AtomicBool::new(false));
    let serve = Served {
        path: spec.path.to_string(),
        state: spec.state.map(str::to_string),
        provider: spec.provider.to_string(),
        app: spec.app.to_string(),
        quiet,
    };
    let stopped = Arc::clone(&stop);
    std::thread::Builder::new()
        .name("llx-sign-in".into())
        .spawn(move || serve.run(&listener, &sender, &stopped))
        .map_err(|error| format!("cannot wait for the sign-in: {error}"))?;
    Ok(Callback {
        redirect: format!("http://127.0.0.1:{port}{}", spec.path),
        codes,
        stop,
        port,
    })
}

#[expect(
    clippy::disallowed_methods,
    reason = "a backoff: the sign-in asked to give the port up has no event to wait on"
)]
fn bind(ports: &[u16]) -> Result<TcpListener, String> {
    let mut last = String::from("no port to listen on");
    for &port in ports {
        for attempt in 0..ATTEMPTS {
            match TcpListener::bind(("127.0.0.1", port)) {
                Ok(listener) => return Ok(listener),
                Err(error) if error.kind() == std::io::ErrorKind::AddrInUse && port != 0 => {
                    last = format!("port {port} is in use: close the sign-in holding it");
                    if attempt == 0 {
                        ask_to_free(port);
                    }
                    std::thread::sleep(Duration::from_millis(200));
                }
                Err(error) => return Err(error.to_string()),
            }
        }
    }
    Err(last)
}

/// Ask a sign-in waiting on `port` (an earlier one, or another program's) to give it up.
fn ask_to_free(port: u16) {
    if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) {
        let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
        let _ = write!(
            stream,
            "GET {CANCEL} HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\nConnection: close\r\n\r\n"
        );
        let _ = std::io::Read::read(&mut stream, &mut [0u8; 64]);
    }
}

struct Served {
    path: String,
    state: Option<String>,
    provider: String,
    app: String,
    quiet: Duration,
}

impl Served {
    fn run(
        self,
        listener: &TcpListener,
        sender: &SyncSender<Result<String, String>>,
        stop: &AtomicBool,
    ) {
        for stream in listener.incoming() {
            if stop.load(Ordering::SeqCst) {
                return;
            }
            let Ok(stream) = stream else { continue };
            // One connection at a time: one that says nothing must not hold up the redirect.
            let _ = stream.set_read_timeout(Some(self.quiet));
            let mut line = String::new();
            if BufReader::new(&stream).read_line(&mut line).is_err() {
                continue;
            }
            let target = line.split_whitespace().nth(1).unwrap_or("");
            if let Some(outcome) = self.answer(&stream, target) {
                let _ = sender.send(outcome);
                return;
            }
        }
    }

    /// Answer one request; the outcome when it ends the wait.
    fn answer(&self, stream: &TcpStream, target: &str) -> Option<Result<String, String>> {
        let route = target.split(['?', '#']).next().unwrap_or("");
        if route == CANCEL {
            respond(stream, "200 OK", "text/plain", "Sign-in cancelled");
            return Some(Err("cancelled by a newer sign-in".into()));
        }
        if route != self.path {
            let page = page::failure("Callback route not found.", None);
            respond(stream, "404 Not Found", "text/html", &page);
            return None;
        }
        if let Some(error) = query_value(target, "error") {
            let why = query_value(target, "error_description").unwrap_or(error);
            let heading = format!("{} sign-in failed.", self.provider);
            respond(
                stream,
                "400 Bad Request",
                "text/html",
                &page::failure(&heading, Some(&why)),
            );
            return Some(Err(why));
        }
        if self.state.is_some() && query_value(target, "state") != self.state {
            // A stray or forged request: refused, and the real redirect is still awaited.
            respond(stream, "400 Bad Request", "text/plain", "State mismatch");
            return None;
        }
        let Some(code) = query_value(target, "code").filter(|code| !code.is_empty()) else {
            let page = page::failure("The redirect carried no authorization code.", None);
            respond(stream, "400 Bad Request", "text/html", &page);
            return None;
        };
        let page = page::success(&self.app, &self.provider);
        respond(stream, "200 OK", "text/html", &page);
        Some(Ok(code))
    }
}

fn respond(mut stream: &TcpStream, status: &str, kind: &str, body: &str) {
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: {kind}; charset=utf-8\r\nContent-Length: {}\r\n\
         Connection: close\r\n\r\n{body}",
        body.len()
    );
}

#[cfg(test)]
#[path = "loopback_tests.rs"]
mod tests;
//! The pieces of an OAuth sign-in: a PKCE pair, random state, what a person pasted, the claims
//! of a token, and opening the sign-in address in the system browser.

use base64::Engine;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use serde_json::Value;
use sha2::{Digest, Sha256};

use crate::http::query_value;

/// A PKCE verifier and its S256 challenge.
pub fn pkce() -> Result<(String, String), String> {
    let verifier = random(32)?;
    let challenge = URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()));
    Ok((verifier, challenge))
}

/// `bytes` random bytes, URL-safe base64 without padding; an error when the OS has none to give.
pub fn random(bytes: usize) -> Result<String, String> {
    let mut buffer = vec![0u8; bytes];
    getrandom::fill(&mut buffer).map_err(|e| format!("the system gave no randomness: {e}"))?;
    Ok(URL_SAFE_NO_PAD.encode(buffer))
}

/// What a person pasted when the browser could not reach the callback: the address the browser
/// ended on (its `code` and `state`), or the code alone.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Pasted {
    pub code: Option<String>,
    pub state: Option<String>,
    /// The provider's refusal, when the address carries one.
    pub error: Option<String>,
}

/// `input` read as an address when it has a query, else as the code alone.
pub fn pasted(input: &str) -> Pasted {
    let input = input.trim();
    // Not an address: the code alone (or nothing).
    if !input.contains('?') {
        return Pasted {
            code: Some(input.to_string()).filter(|code| !code.is_empty()),
            state: None,
            error: None,
        };
    }
    Pasted {
        code: query_value(input, "code").filter(|code| !code.is_empty()),
        state: query_value(input, "state"),
        error: query_value(input, "error"),
    }
}

/// The claims of a JWT, unverified: the server that issued it checks it, this only reads what
/// it says about the account and its expiry.
pub fn claims(token: &str) -> Option<Value> {
    let payload = token.split('.').nth(1)?;
    let bytes = URL_SAFE_NO_PAD.decode(payload.trim_end_matches('=')).ok()?;
    serde_json::from_slice(&bytes).ok()
}

/// Open `address` in the system browser; nothing happens where none can be started (the person
/// opens the address shown instead).
pub fn open(address: &str) {
    #[cfg(target_os = "macos")]
    opened("open", address);
    #[cfg(not(target_os = "macos"))]
    opened("xdg-open", address);
}

/// Hand `address` to the opener `program`, started in the background of a shell that ends at
/// once: an opener may stay until the browser it started is closed (`xdg-open` where no desktop
/// is known), and the sign-in waits for the callback meanwhile. The shell is waited for, so a
/// long session keeps no zombie; the opener, left to the system, is reaped by it.
/// Its streams go nowhere: a browser's messages never reach the terminal llx draws in.
fn opened(program: &str, address: &str) {
    use std::process::{Command, Stdio};
    let command = Command::new("sh")
        .args(["-c", "\"$0\" \"$1\" &", program, address])
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn();
    let _ = command.and_then(|mut child| child.wait());
}

#[cfg(test)]
#[path = "oauth_tests.rs"]
mod tests;
//! The page the person's browser shows when signing in finishes: success or failure.

/// A loop: the mark of the page, drawn inline so the page needs nothing else.
const MARK: &str = "<svg viewBox=\"0 0 48 48\" width=\"56\" height=\"56\" aria-hidden=\"true\">\
    <path d=\"M36 14a15 15 0 1 0 3.6 15\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"3.5\" \
    stroke-linecap=\"round\"/><path d=\"M38 6v9h-9\" fill=\"none\" stroke=\"currentColor\" \
    stroke-width=\"3.5\" stroke-linecap=\"round\" stroke-linejoin=\"round\"/></svg>";

const STYLE: &str = r#"
:root { --text: #fafafa; --text-dim: #a1a1aa; --page-bg: #09090b;
  --font-sans: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
  --font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; }
* { box-sizing: border-box; }
html { color-scheme: dark; }
body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center; padding: 24px;
  background: var(--page-bg); color: var(--text); font-family: var(--font-sans); text-align: center; }
main { width: 100%; max-width: 560px; display: flex; flex-direction: column; align-items: center; }
.mark { color: var(--text-dim); margin-bottom: 20px; }
h1 { margin: 0 0 10px; font-size: 28px; line-height: 1.15; font-weight: 650; }
p { margin: 0; line-height: 1.7; color: var(--text-dim); font-size: 15px; }
.details { margin-top: 16px; font-family: var(--font-mono); font-size: 13px; color: var(--text-dim);
  white-space: pre-wrap; word-break: break-word; }
"#;

fn escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&#39;")
}

fn page(heading: &str, message: &str, details: Option<&str>) -> String {
    let details = details
        .map(|details| format!("<div class=\"details\">{}</div>", escape(details)))
        .unwrap_or_default();
    format!(
        "<!doctype html>\n<html lang=\"en\">\n<head>\n<meta charset=\"utf-8\" />\n\
         <meta name=\"viewport\" content=\"width=device-width, initial-scale=1\" />\n\
         <title>{heading}</title>\n<style>{STYLE}</style>\n</head>\n<body>\n<main>\n\
         <div class=\"mark\">{MARK}</div>\n<h1>{heading}</h1>\n<p>{message}</p>\n{details}\n\
         </main>\n</body>\n</html>",
        heading = escape(heading),
        message = escape(message),
    )
}

/// `app` came back from signing in to `provider`.
pub(crate) fn success(app: &str, provider: &str) -> String {
    page(
        "Authentication successful",
        &format!(
            "{app} is signing in to {provider}. You can close this tab and return to the terminal."
        ),
        None,
    )
}

pub(crate) fn failure(message: &str, details: Option<&str>) -> String {
    page("Authentication failed", message, details)
}

#[cfg(test)]
#[path = "page_tests.rs"]
mod tests;
//! A request asked again when the answer says a moment's wait may mend it: at most [`ATTEMPTS`]
//! times, the pause doubling between them. Which answers those are is the caller's to say
//! ([`TRANSIENT`] for the statuses every host means so); a request that went out and got no whole
//! answer (`HttpError::Unanswered`) may have been acted on and billed, and is sent again only as
//! the caller's [`Resend`] says.

use std::time::{Duration, Instant};

/// Attempts at most, the first among them.
const ATTEMPTS: u32 = 3;
/// The first pause; each next one is twice as long.
pub const PAUSE: Duration = Duration::from_millis(800);
/// Statuses a moment's wait may mend on any host: a timeout, an upstream gone or overloaded.
pub const TRANSIENT: [u16; 6] = [408, 500, 502, 503, 504, 529];

/// What one attempt came to.
pub enum Attempt<T, E> {
    /// The answer, or a failure no wait mends.
    Done(Result<T, E>),
    /// A failure another attempt may mend.
    Again(E),
    /// The same, after the wait the host asked for (`Retry-After`), when it is longer than the
    /// pause; never past the deadline.
    After(E, Duration),
    /// The request went out and no whole answer came back: sent again as [`Resend`] says.
    Unanswered(E),
}

/// Whether a request that went out unanswered is sent again.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Resend {
    /// Never: what it cost would be paid twice.
    Never,
    /// Once more at most, as another attempt.
    Once,
}

/// `attempt` until it is done, or its last failure after [`ATTEMPTS`]; `pause` before the second.
/// No pause is slept past `until`: the failure is returned instead.
#[expect(
    clippy::disallowed_methods,
    reason = "a backoff between attempts, which no event ends sooner"
)]
pub fn retried<T, E>(
    pause: Duration,
    until: Option<Instant>,
    mut resend: Resend,
    mut attempt: impl FnMut() -> Attempt<T, E>,
) -> Result<T, E> {
    let mut wait = pause;
    let mut made = 0;
    loop {
        made += 1;
        let error = match (attempt(), resend) {
            (Attempt::Done(result), _) => return result,
            (Attempt::Again(error), _) => error,
            // A wait past a minute is a limit of hours: said at once, not slept through.
            (Attempt::After(error, asked), _) if asked > LONGEST => return Err(error),
            (Attempt::After(error, asked), _) => {
                wait = wait.max(asked);
                error
            }
            (Attempt::Unanswered(error), Resend::Never) => return Err(error),
            // Sent again as any attempt is, after the pause; the next one is not.
            (Attempt::Unanswered(error), Resend::Once) => {
                resend = Resend::Never;
                error
            }
        };
        if made == ATTEMPTS || until.is_some_and(|at| Instant::now() + wait >= at) {
            return Err(error);
        }
        std::thread::sleep(wait);
        wait = grown(wait);
    }
}

/// The longest wait a host's `Retry-After` is kept to: a longer one is a limit of hours, better
/// said at once than slept through.
const LONGEST: Duration = Duration::from_secs(60);

/// The pause after `wait`: twice it, never past a minute.
fn grown(wait: Duration) -> Duration {
    wait.saturating_mul(2).min(LONGEST)
}

/// A `Retry-After` header's wait, in seconds (a date is not read).
pub fn after(header: Option<&str>) -> Option<Duration> {
    let seconds: f64 = header?.trim().parse().ok()?;
    Duration::try_from_secs_f64(seconds).ok()
}

#[cfg(test)]
#[path = "retry_tests.rs"]
mod tests;
//! Server-sent events, read from a whole streamed body: each event's `data`, parsed as JSON.

use serde_json::Value;

/// The JSON `data` of each event in `body`, in order, read as the caller goes: a long stream's
/// thousands of events are never held at once. Multi-line data is joined, comments and `[DONE]`
/// are skipped, and data that is not JSON is left out.
pub fn events(body: &str) -> impl Iterator<Item = Value> + '_ {
    let mut lines = body.lines();
    let mut data = String::new();
    std::iter::from_fn(move || {
        loop {
            let line = lines
                .next()
                .map(|line| line.strip_suffix('\r').unwrap_or(line));
            match line {
                // An event ends at a blank line, the last at the body's end. `[DONE]` and
                // anything else that is not JSON fail to parse and are left out.
                Some("") | None => {
                    let event = serde_json::from_str(&data).ok();
                    data.clear();
                    if event.is_some() || line.is_none() {
                        return event;
                    }
                }
                Some(line) => {
                    if let Some(value) = line.strip_prefix("data:") {
                        if !data.is_empty() {
                            data.push('\n');
                        }
                        data.push_str(value.strip_prefix(' ').unwrap_or(value));
                    }
                }
            }
        }
    })
}

#[cfg(test)]
#[path = "sse_tests.rs"]
mod tests;
//! Credential files: `<config>/<app slug>/<name>`, readable by the person alone (0600).
//! What they hold is never printed or logged.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use crate::App;

/// `<config>/<app slug>`: `$XDG_CONFIG_HOME`, else `~/.config`.
pub fn dir(app: App) -> Option<PathBuf> {
    let base = std::env::var_os("XDG_CONFIG_HOME")
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".config")))?;
    Some(base.join(app.slug))
}

/// `<config>/<app slug>/<name>`.
pub fn path(app: App, name: &str) -> Option<PathBuf> {
    dir(app).map(|dir| dir.join(name))
}

/// The file's text, trimmed; `None` when it is missing or empty. Trimmed in place: a file of
/// megabytes (the model catalog) is not held twice.
pub fn read(path: &Path) -> Option<String> {
    let mut text = std::fs::read_to_string(path).ok()?;
    text.truncate(text.trim_end().len());
    text.drain(..text.len() - text.trim_start().len());
    (!text.is_empty()).then_some(text)
}

/// Write `text` to `path`, readable by the person alone: whole or not at all, through a new file
/// renamed over the old one, so a save cut short (a process ending mid-write) leaves the old one.
pub fn save(path: &Path, text: &str) -> std::io::Result<()> {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    // Its own name per save, the whole file name kept: two saves at once, from two processes or
    // two threads of one (a catalog's refresh and a sign-in), never write into one file, nor do
    // two files of one stem (`models.json`, `models.etag`).
    static SAVES: AtomicU64 = AtomicU64::new(0);
    let Some(name) = path.file_name() else {
        return Err(std::io::Error::other(format!(
            "{}: not a file",
            path.display()
        )));
    };
    let mut temporary = name.to_os_string();
    let n = SAVES.fetch_add(1, Ordering::Relaxed);
    temporary.push(format!(".tmp-{}-{n}", std::process::id()));
    let temporary = path.with_file_name(temporary);
    let mut options = std::fs::OpenOptions::new();
    // New, so it is created at 0600 whatever a file left behind had.
    options.write(true).create_new(true);
    std::os::unix::fs::OpenOptionsExt::mode(&mut options, 0o600);
    let written = options
        .open(&temporary)
        .and_then(|mut file| file.write_all(text.as_bytes()))
        .and_then(|()| std::fs::rename(&temporary, path));
    if written.is_err() {
        // What is left of it is nobody's; the save's own error is the one to report.
        let _ = std::fs::remove_file(&temporary);
    }
    written
}

/// Remove `path`; whether there was one.
pub fn remove(path: &Path) -> std::io::Result<bool> {
    match std::fs::remove_file(path) {
        Ok(()) => Ok(true),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(false),
        Err(error) => Err(error),
    }
}

/// `text` as a key, trimmed; `None` when it cannot be one (empty, or with spaces inside).
pub fn as_key(text: &str) -> Option<&str> {
    let key = text.trim();
    let bad = key.is_empty() || key.contains(|c: char| c.is_whitespace() || c.is_control());
    (!bad).then_some(key)
}

/// `key` as it may be shown: its first six and last four characters, or nothing of a short one.
#[must_use]
pub fn masked(key: &str) -> String {
    let chars: Vec<char> = key.chars().collect();
    if chars.len() < 16 {
        return "...".into();
    }
    let start: String = chars[..6].iter().collect();
    let end: String = chars[chars.len() - 4..].iter().collect();
    format!("{start}...{end}")
}

#[cfg(test)]
#[path = "store_tests.rs"]
mod tests;
//! The hosts looked for: the well-known local servers at the address each listens on by default,
//! then those the person's settings name, local or not.

use crate::{Host, Kind};

/// A host the person's settings name.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Custom {
    pub name: String,
    pub kind: Kind,
    /// `http://box:8080/v1`, or the server's address alone (`/v1` is added).
    pub url: String,
    /// The key it asks for; empty for none.
    pub key: String,
    /// Its models, for a host that lists none.
    pub models: Vec<String>,
    /// Its models' context; 0 for unsaid.
    pub context: u64,
    /// The most a reply writes; 0 for unsaid.
    pub output: u64,
}

/// Whether the well-known hosts are looked for.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Known {
    Looked,
    /// Only the settings' own: a test's, or a machine where the person turned them off.
    Skipped,
}

/// Every host that may run models: Ollama's (at `ollama_host`, as `OLLAMA_HOST` names it, else
/// its default), LM Studio's and llama.cpp's server's, then `custom`. A custom host of a known
/// one's id replaces it.
#[must_use]
pub fn hosts(ollama_host: Option<&str>, known: Known, custom: &[Custom]) -> Vec<Host> {
    let mut hosts: Vec<Host> = match known {
        Known::Skipped => vec![],
        Known::Looked => vec![
            plain("ollama", "Ollama", &ollama(ollama_host)),
            plain("lmstudio", "LM Studio", "http://127.0.0.1:1234/v1"),
            plain("llama.cpp", "llama.cpp", "http://127.0.0.1:8080/v1"),
        ],
    };
    for custom in custom {
        let id = custom.name.trim().to_ascii_lowercase();
        if id.is_empty() || custom.url.trim().is_empty() {
            continue;
        }
        hosts.retain(|host| host.id != id);
        hosts.push(Host {
            id,
            name: custom.name.trim().to_string(),
            kind: custom.kind,
            base: base(&custom.url),
            key: custom.key.clone(),
            models: custom.models.clone(),
            context: custom.context,
            output: custom.output,
        });
    }
    hosts
}

fn plain(id: &str, name: &str, base: &str) -> Host {
    Host {
        id: id.into(),
        name: name.into(),
        base: base.into(),
        ..Host::default()
    }
}

/// Where chat completions are at `url`: as written when it names a path, else its `/v1`.
pub(crate) fn base(url: &str) -> String {
    let url = url.trim().trim_end_matches('/');
    let rest = url.split_once("://").map_or(url, |(_, rest)| rest);
    match rest.contains('/') {
        true => url.to_string(),
        false => format!("{url}/v1"),
    }
}

/// Ollama's address from `OLLAMA_HOST` as Ollama reads it: a scheme, a host and a port, each
/// optional; an address it listens on for every interface is reached on this machine.
fn ollama(host: Option<&str>) -> String {
    let host = host.map_or("", str::trim).trim_end_matches('/');
    let (scheme, rest) = host.split_once("://").unwrap_or(("http", host));
    let (name, port) = match rest.rsplit_once(':') {
        Some((name, port)) if port.parse::<u16>().is_ok() => (name, port),
        Some(_) | None => (rest, "11434"),
    };
    let name = match name {
        "" | "0.0.0.0" | "[::]" => "127.0.0.1",
        name => name,
    };
    format!("{scheme}://{name}:{port}/v1")
}

#[cfg(test)]
#[path = "hosts_tests.rs"]
mod tests;
//! The model servers the catalog does not know, of two kinds. Those on the person's own machine
//! ([`Kind::Local`]): Ollama, LM Studio, llama.cpp's server where each listens by default, and
//! any the settings name as local. And any other host that speaks OpenAI's chat completions
//! ([`Kind::Any`]), wherever it is, which only the settings name. No list of their models is
//! kept: a host says what it runs when it is asked ([`models`]), a local one with the context
//! each model is loaded with where it tells it. Whoever composes the providers calls them over
//! chat completions at [`Host::base`].

use std::time::Duration;

use provider_kit::App;
use provider_kit::http::Web;

mod hosts;
mod probe;

pub use hosts::{Custom, Known, hosts};
pub use probe::{entry, models};

/// What a host is, which decides how it is asked and called.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum Kind {
    /// A server on the person's own machine: one request at a time, tens of tokens a second, a
    /// context it was loaded with.
    #[default]
    Local,
    /// Any host of chat completions, wherever it is: called as the catalog's plain hosts are.
    Any,
}

/// A server that may run models: where it is, and what it is called.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Host {
    /// What a choice names it by: `ollama`, `lmstudio`, `llama.cpp`, or a name the settings give.
    pub id: String,
    /// What a person reads.
    pub name: String,
    pub kind: Kind,
    /// Where its chat completions are: `http://127.0.0.1:11434/v1`.
    pub base: String,
    /// The key it asks for; empty when it asks for none.
    pub key: String,
    /// The models the settings say it has, for a host that lists none; empty: it is asked.
    pub models: Vec<String>,
    /// The context of its models as the settings say it; 0: as the host says, else unknown.
    pub context: u64,
    /// The most a reply writes as the settings say it; 0: the kind's own.
    pub output: u64,
}

impl Host {
    /// Where its other endpoints are: [`Host::base`] without the `/v1` of OpenAI's.
    pub(crate) fn root(&self) -> &str {
        self.base.strip_suffix("/v1").unwrap_or(&self.base)
    }
}

/// How a host is asked what it runs: a GET answered with a body, or nothing.
pub trait Get: Send + Sync {
    /// The body `address` answers a GET with, `key` its bearer when not empty; `None` when it
    /// did not answer 200.
    fn get(&self, address: &str, key: &str) -> Option<String>;
}

/// How long a host on this machine is waited for: it answers in milliseconds, and a list the
/// person is looking at must not hang on one that is gone.
const PATIENCE: Duration = Duration::from_secs(2);
/// And a host anywhere: a TLS handshake away.
const FAR: Duration = Duration::from_secs(5);

/// [`Get`] over the network.
pub struct Asked(Web);

impl Asked {
    #[must_use]
    pub fn new(app: App, kind: Kind) -> Self {
        Self(Web::new(
            app,
            match kind {
                Kind::Local => PATIENCE,
                Kind::Any => FAR,
            },
        ))
    }
}

impl Get for Asked {
    fn get(&self, address: &str, key: &str) -> Option<String> {
        let bearer = format!("Bearer {key}");
        let headers: &[(&str, &str)] = match key.is_empty() {
            true => &[],
            false => &[("Authorization", &bearer)],
        };
        let reply = self.0.get(address, headers).ok()?;
        (reply.status == 200).then_some(reply.body)
    }
}
//! What a host runs: the models its `/v1/models` lists, and the context each is loaded with, as
//! the host's own API says it: llama.cpp's `/props` (its one model's), LM Studio's
//! `/api/v0/models` and Ollama's `/api/ps` (each model loaded). A host is asked in each of these
//! dialects until one answers, so one that listens where another does by default is still read.
//! A context no one says stays unknown (0): a model not loaded yet has none.

use contracts::catalog::{Effort, ModelEntry};
use serde_json::Value;

use crate::{Get, Host, Kind};

/// The most a reply writes, in tokens: a local model writes tens of tokens a second, so a reply
/// that runs away is minutes of nothing; one the limit cuts off is gone on from.
const REPLY: u64 = 8_192;

/// A context a dialect names: a model's, or every model's (`None`) where the host runs one.
type Named = (Option<String>, u64);

/// The chat models `host` runs, in its order; `None` when it does not answer. Those the settings
/// list are taken as said, the host not asked.
pub fn models(host: &Host, http: &dyn Get) -> Option<Vec<ModelEntry>> {
    let ids: Vec<String> = match host.models.is_empty() {
        false => host.models.clone(),
        true => {
            let listed = asked(host, http, &format!("{}/models", host.base))?;
            let ids = listed.get("data")?.as_array()?.iter();
            let ids = ids.filter_map(|model| model["id"].as_str());
            ids.filter(|id| !id.to_ascii_lowercase().contains("embed"))
                .map(str::to_string)
                .collect()
        }
    };
    // What a local host loaded each model with, unless the settings say it.
    let named = match (host.kind, host.context) {
        (Kind::Local, 0) => llama(host, http)
            .or_else(|| lm_studio(host, http))
            .or_else(|| ollama(host, http)),
        (Kind::Local | Kind::Any, _) => None,
    };
    let context = |id: &str| {
        let named = named.iter().flatten();
        let said = named
            .filter(|(model, _)| model.as_deref().is_none_or(|m| m == id))
            .map(|(_, context)| *context)
            .next();
        said.unwrap_or(host.context)
    };
    Some(
        (ids.into_iter())
            .map(|id| entry(host, &id, context(&id)))
            .collect(),
    )
}

/// Model `id` of `host` with `context` (0: unknown): no levels, and the most a reply writes as
/// the settings say it, else the kind's own.
pub fn entry(host: &Host, id: &str, context: u64) -> ModelEntry {
    let output = match (host.output, host.kind, context) {
        (0, Kind::Any, _) => 0,
        (0, Kind::Local, 0) => REPLY,
        // A quarter of a small context: the rest is the conversation's.
        (0, Kind::Local, context) => (context / 4).min(REPLY),
        (own, ..) => own,
    };
    ModelEntry {
        id: id.to_string(),
        name: id.to_string(),
        efforts: vec![],
        default: Effort::Off,
        context,
        output,
        marks: false,
    }
}

fn asked(host: &Host, http: &dyn Get, address: &str) -> Option<Value> {
    serde_json::from_str(&http.get(address, &host.key)?).ok()
}

/// llama.cpp's server: the context its model is loaded with.
fn llama(host: &Host, http: &dyn Get) -> Option<Vec<Named>> {
    let props = asked(host, http, &format!("{}/props", host.root()))?;
    let context = props.pointer("/default_generation_settings/n_ctx")?;
    Some(vec![(None, context.as_u64()?)])
}

/// LM Studio: each loaded model's context.
fn lm_studio(host: &Host, http: &dyn Get) -> Option<Vec<Named>> {
    let listed = asked(host, http, &format!("{}/api/v0/models", host.root()))?;
    let models = listed.get("data")?.as_array()?.iter();
    Some(
        models
            .filter_map(|model| {
                let context = model["loaded_context_length"].as_u64()?;
                Some((Some(model["id"].as_str()?.to_string()), context))
            })
            .collect(),
    )
}

/// Ollama: each running model's context.
fn ollama(host: &Host, http: &dyn Get) -> Option<Vec<Named>> {
    let running = asked(host, http, &format!("{}/api/ps", host.root()))?;
    let models = running.get("models")?.as_array()?.iter();
    Some(
        models
            .filter_map(|model| {
                let context = model["context_length"].as_u64()?;
                let id = model["name"].as_str().or_else(|| model["model"].as_str())?;
                Some((Some(id.to_string()), context))
            })
            .collect(),
    )
}

#[cfg(test)]
#[path = "probe_tests.rs"]
mod tests;
//! models.dev's files in `data/` (MODELS.md), resolved as models.dev resolves them, into one
//! document in the shape of its v2 API, cut by the catalog's types (`src/types.rs`) as a fetched
//! catalog is, built into the crate. The rules (models.dev `generate.ts` and `generate-v2.ts`): a
//! provider model with a `base_model` is that lab model (less its identity and links) with the
//! provider file deep-merged over it (tables key by key, arrays and values replaced), less each
//! `base_model_omit` path; its modalities are the provider file's when it has them; its APIs are
//! its own `[api.*]` tables, else the provider's default API, the protocol from the SDK package and
//! the address from the table, the provider, or the SDK's default.

#![expect(
    clippy::unwrap_used,
    clippy::expect_used,
    clippy::panic,
    clippy::unreachable,
    reason = "a build script fails the build: its panic is the error message"
)]

use std::fs;
use std::path::Path;

use serde_json::{Map, Value, json};

/// The catalog's types, the one place that says which fields llx keeps.
#[path = "src/types.rs"]
#[expect(
    dead_code,
    unreachable_pub,
    reason = "the build reads the types, not their methods"
)]
mod types;

/// models.dev `DEFAULT_NPM_BASE_URLS`, for the packages the copied providers use.
const DEFAULT_BASE_URLS: &[(&str, &str)] = &[
    ("@ai-sdk/openai", "https://api.openai.com/v1"),
    ("@ai-sdk/anthropic", "https://api.anthropic.com/v1"),
    (
        "@ai-sdk/google",
        "https://generativelanguage.googleapis.com/v1beta",
    ),
    ("@ai-sdk/mistral", "https://api.mistral.ai/v1"),
    ("@ai-sdk/cerebras", "https://api.cerebras.ai/v1"),
    ("@ai-sdk/xai", "https://api.x.ai/v1"),
    ("@ai-sdk/groq", "https://api.groq.com/openai/v1"),
    ("@ai-sdk/deepinfra", "https://api.deepinfra.com/v1/openai"),
    ("@ai-sdk/togetherai", "https://api.together.xyz/v1"),
    ("@ai-sdk/perplexity", "https://api.perplexity.ai"),
];

/// What a lab model gives a provider model: not its identity or links.
const NOT_INHERITED: &[&str] = &["id", "benchmarks", "license", "links", "weights"];

fn main() {
    println!("cargo:rerun-if-changed=data");
    // The types cut the files: a field they gain or lose changes the built-in catalog.
    println!("cargo:rerun-if-changed=src/types.rs");
    let data = Path::new("data");
    let mut providers = Map::new();
    for (id, path) in entries(&data.join("providers")) {
        let provider = read(&path.join("provider.toml"));
        let mut models = Map::new();
        let folder = path.join("models");
        for (model_id, file) in files(&folder, &folder) {
            let model = resolve(read(&file), &provider, &data.join("models"));
            // Cut by the types llx reads it with: one that does not read as a model is left out,
            // as a run would leave it out.
            if let Ok(model) = serde_json::from_value::<types::Model>(model) {
                models.insert(model_id, serde_json::to_value(model).unwrap());
            }
        }
        let field = |key: &str| provider.get(key).cloned().unwrap_or(Value::Null);
        providers.insert(
            id.clone(),
            json!({"id": id, "name": field("name"), "env": field("env"), "models": models}),
        );
    }
    // Deflated, the JSON takes a fifteenth of its size in the binary, inflated only by a run that
    // reads it.
    let document = Value::Object(providers).to_string();
    let packed = miniz_oxide::deflate::compress_to_vec(document.as_bytes(), 10);
    let out = Path::new(&std::env::var("OUT_DIR").unwrap()).join("catalog.json.deflate");
    fs::write(out, packed).unwrap();
}

/// A provider model file, resolved.
fn resolve(mut own: Map<String, Value>, provider: &Map<String, Value>, labs: &Path) -> Value {
    own.remove("schema");
    let base = own.remove("base_model");
    let omit = own.remove("base_model_omit");
    let mut model = match base.as_ref().and_then(Value::as_str) {
        Some(base) => {
            let path = labs.join(format!("{base}.toml"));
            let mut lab = read(&path);
            lab.remove("schema");
            for key in NOT_INHERITED {
                lab.remove(*key);
            }
            let mut model = Value::Object(lab);
            merge(&mut model, &Value::Object(own.clone()));
            model
        }
        None => Value::Object(own.clone()),
    };
    for path in omit
        .iter()
        .flat_map(|o| o.as_array().cloned().unwrap_or_default())
    {
        remove(&mut model, path.as_str().unwrap_or(""));
    }
    if let Some(modalities) = own.get("modalities") {
        model["modalities"] = modalities.clone();
    }
    if model.get("type").is_none() {
        model["type"] = json!("chat");
    }
    let merged = model.get("api").cloned().unwrap_or(Value::Null);
    model["api"] = apis(own.get("api"), provider);
    carry_freeform(&mut model, &merged);
    model
}

/// The free-text tools each API takes, from the lab's and the provider's `[api.*]` tables merged:
/// the API's own list, over the model's.
fn carry_freeform(model: &mut Value, merged: &Value) {
    let Some(apis) = model["api"].as_object_mut() else {
        return;
    };
    for (protocol, api) in apis {
        if let Some(kinds) = merged.pointer(&format!("/{protocol}/capabilities/tools/freeform")) {
            api["capabilities"] = json!({"tools": {"freeform": kinds}});
        }
    }
}

/// models.dev's merge: tables key by key, everything else replaced.
fn merge(base: &mut Value, over: &Value) {
    match (base, over) {
        (Value::Object(base), Value::Object(over)) => {
            for (key, value) in over {
                match base.get_mut(key) {
                    Some(slot @ Value::Object(_)) if value.is_object() => merge(slot, value),
                    _ => {
                        base.insert(key.clone(), value.clone());
                    }
                }
            }
        }
        (base, over) => *base = over.clone(),
    }
}

/// Drop a dotted path (`limit.input`).
fn remove(model: &mut Value, path: &str) {
    let mut parts: Vec<&str> = path.split('.').collect();
    let Some(last) = parts.pop() else {
        return;
    };
    let mut at = model;
    for part in parts {
        match at.get_mut(part) {
            Some(next) => at = next,
            None => return,
        }
    }
    if let Some(map) = at.as_object_mut() {
        map.remove(last);
    }
}

/// A model's APIs: its own tables, or the provider's default API.
fn apis(tables: Option<&Value>, provider: &Map<String, Value>) -> Value {
    let npm = provider.get("npm").and_then(Value::as_str).unwrap_or("");
    let address = |table: &Value, sdk: &str| {
        let url = table
            .get("base_url")
            .and_then(Value::as_str)
            .or_else(|| provider.get("api").and_then(Value::as_str))
            .or_else(|| {
                DEFAULT_BASE_URLS
                    .iter()
                    .find(|(p, _)| *p == sdk)
                    .map(|(_, u)| *u)
            })
            .unwrap_or("");
        url.trim_end_matches('/').to_string()
    };
    let mut out = Map::new();
    match tables.and_then(Value::as_object) {
        Some(tables) => {
            for (protocol, table) in tables {
                let sdk = table.pointer("/sdk/aisdk").and_then(Value::as_str);
                let sdk = sdk.filter(|s| *s != "none").unwrap_or(npm);
                out.insert(protocol.clone(), json!({"base_url": address(table, sdk)}));
            }
        }
        None => {
            out.insert(
                protocol(npm).into(),
                json!({"base_url": address(&Value::Null, npm)}),
            );
        }
    }
    Value::Object(out)
}

/// models.dev `resolveProtocol`, for a chat model.
fn protocol(npm: &str) -> &'static str {
    match npm {
        "@ai-sdk/anthropic" => "messages",
        "@ai-sdk/openai" | "@ai-sdk/azure" | "@ai-sdk/xai" => "responses",
        "@ai-sdk/google" => "generate-content",
        _ => "chat-completions",
    }
}

/// The folders under `dir`, by name.
fn entries(dir: &Path) -> Vec<(String, std::path::PathBuf)> {
    let mut out: Vec<_> = fs::read_dir(dir)
        .expect("data/providers")
        .flatten()
        .filter(|entry| entry.path().is_dir())
        .map(|entry| {
            (
                entry.file_name().to_string_lossy().to_string(),
                entry.path(),
            )
        })
        .collect();
    out.sort();
    out
}

/// Every TOML file under `dir`, its id the path from `base` without `.toml`.
fn files(base: &Path, dir: &Path) -> Vec<(String, std::path::PathBuf)> {
    let mut out = vec![];
    for entry in fs::read_dir(dir).into_iter().flatten().flatten() {
        let path = entry.path();
        if path.is_dir() {
            out.extend(files(base, &path));
        } else if path.extension().is_some_and(|ext| ext == "toml") {
            let id = path.strip_prefix(base).unwrap().with_extension("");
            out.push((id.to_string_lossy().into_owned(), path));
        }
    }
    out.sort();
    out
}

fn read(path: &Path) -> Map<String, Value> {
    let text = fs::read_to_string(path).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    let table: toml::Table =
        toml::from_str(&text).unwrap_or_else(|e| panic!("{}: {e}", path.display()));
    let Value::Object(map) = serde_json::to_value(table).unwrap() else {
        unreachable!("a TOML document is a table")
    };
    map
}
//! The model catalog: what llx knows of models and their providers, as models.dev knows it (see
//! MODELS.md), and in one place only. The base is models.dev's own files in `data/`, resolved at
//! build time into the shape of its v2 API; models.dev's published v2 API, fetched in the
//! background ([`source`]), goes over it. A model's window, reasoning levels, default level,
//! price and API address all come from here. Reading a catalog decodes none of its models: each
//! is decoded when asked for (`Provider`).

mod provider;
pub mod source;
pub mod switch;
mod types;

use std::collections::BTreeMap;
use std::sync::OnceLock;

use contracts::catalog::{Effort, ModelEntry};
use serde_json::Value;

use provider::Provider;
use types::{Model, Reasoning};

/// The providers listed first, in this order; the rest follow by id.
pub const POPULAR: [&str; 18] = [
    "openai",
    "anthropic",
    "google",
    "openrouter",
    "xai",
    "deepseek",
    "mistral",
    "groq",
    "moonshotai",
    "zai",
    "alibaba",
    "togetherai",
    "fireworks-ai",
    "cerebras",
    "nvidia",
    "ollama-cloud",
    "perplexity",
    "deepinfra",
];

/// The protocol llx speaks to any host.
pub const CHAT_COMPLETIONS: &str = "chat-completions";
/// The protocol of OpenAI's own backend, which some of its models are served over alone.
pub const RESPONSES: &str = "responses";
/// Anthropic's own protocol: where a model is served over it too, it is called over it, as its
/// prompt cache and its levels are only there.
pub const MESSAGES: &str = "messages";

/// Every provider llx knows, by id.
#[derive(Debug)]
pub struct Catalog {
    providers: BTreeMap<String, Provider>,
    /// The built-in files it lies over, read the first time a provider it lacks is asked for.
    under: Option<OnceLock<Box<Catalog>>>,
}

impl Catalog {
    /// A document in the shape of models.dev's v2 API: read whole (one cut short is refused), its
    /// models decoded as they are asked for.
    pub(crate) fn parse(text: &str) -> Result<Self, String> {
        let providers = serde_json::from_str(text).map_err(|error| error.to_string())?;
        Ok(Self {
            providers,
            under: None,
        })
    }

    /// models.dev's files built in, inflated.
    #[expect(
        clippy::expect_used,
        reason = "build.rs wrote this document in this shape, and the tests parse it"
    )]
    pub fn built_in() -> Self {
        let packed = include_bytes!(concat!(env!("OUT_DIR"), "/catalog.json.deflate"));
        let inflated = miniz_oxide::inflate::decompress_to_vec(packed);
        let text = (inflated.map_err(|error| error.to_string()))
            .and_then(|bytes| String::from_utf8(bytes).map_err(|error| error.to_string()));
        text.and_then(|text| Self::parse(&text))
            .expect("the built-in catalog is valid")
    }

    /// This catalog over the built-in files: a provider it lacks is the built-in one. They are
    /// read only when such a provider is asked for, or the list of them.
    #[must_use]
    pub(crate) fn over_built_in(self) -> Self {
        let under = Some(OnceLock::new());
        Self { under, ..self }
    }

    fn under(&self) -> Option<&Catalog> {
        let read = self.under.as_ref()?;
        Some(read.get_or_init(|| Box::new(Self::built_in())))
    }

    /// The providers llx can call (a usable model over chat completions), the popular first.
    pub fn ids(&self) -> Vec<&str> {
        let under = self
            .under()
            .into_iter()
            .flat_map(|under| under.providers.keys());
        let mut ids: Vec<&str> = (self.providers.keys().chain(under))
            .map(String::as_str)
            .collect();
        let rank = |id: &str| {
            POPULAR
                .iter()
                .position(|p| *p == id)
                .unwrap_or(POPULAR.len())
        };
        ids.sort_unstable_by_key(|id| (rank(id), *id));
        ids.dedup();
        ids.retain(|id| self.callable(id));
        ids
    }

    /// Whether llx can call `id`, one of [`Catalog::ids`]: its models decoded up to the first
    /// usable one.
    pub fn callable(&self, id: &str) -> bool {
        let found = self.provider(id);
        found.is_some_and(|p| p.models().any(|(_, m)| calls(m, CHAT_COMPLETIONS)))
    }

    /// The provider llx can call whose API is at `base`'s host: a host the settings name there
    /// is that provider under another name. Each provider is asked by its first model with an
    /// address, so none is decoded whole.
    pub fn at(&self, base: &str) -> Option<&str> {
        let host = authority(base)?;
        self.ids().into_iter().find(|id| {
            let models = self.provider(id).into_iter().flat_map(Provider::models);
            let mut hosts =
                models.map(|(_, m)| m.api.values().filter_map(|api| authority(&api.base_url)));
            hosts.find_map(|mut hosts| {
                hosts
                    .next()
                    .map(|first| first == host || hosts.any(|h| h == host))
            }) == Some(true)
        })
    }

    /// Provider `id`: this catalog's, else the built-in one.
    pub fn provider(&self, id: &str) -> Option<&Provider> {
        (self.providers.get(id)).or_else(|| self.under()?.provider(id))
    }

    /// `provider`'s model `id`, when it has one that reads as a model.
    pub fn model(&self, provider: &str, id: &str) -> Option<&Model> {
        self.provider(provider)?.model(id)
    }

    /// Whether `provider`'s model `id` takes tools of free text held to a Lark grammar over
    /// `protocol`. models.dev's v2 API does not publish it: a fetched catalog asks the built-in
    /// files too, which do.
    pub fn takes_lark(&self, provider: &str, id: &str, protocol: &str) -> bool {
        let says = |catalog: &Self| {
            (catalog.model(provider, id)).is_some_and(|model| model.takes_lark(protocol))
        };
        says(self) || self.under().is_some_and(says)
    }

    /// `provider`'s models llx can call over `protocol`, newest first.
    pub fn served(&self, provider: &str, protocol: &str) -> Vec<ModelEntry> {
        let Some(found) = self.provider(provider) else {
            return vec![];
        };
        let mut models: Vec<(&str, &Model)> =
            found.models().filter(|(_, m)| calls(m, protocol)).collect();
        models.sort_by(|a, b| b.1.release_date.cmp(&a.1.release_date));
        models
            .into_iter()
            .map(|(id, model)| entry(id, model))
            .collect()
    }

    /// Whether `provider`'s model `id` is one of those it serves llx over `protocol`
    /// ([`Catalog::served`]), with no other model decoded.
    pub fn serves(&self, provider: &str, id: &str, protocol: &str) -> bool {
        self.model(provider, id).is_some_and(|m| calls(m, protocol))
    }

    /// The entry for `provider`'s model `id`, when the catalog has it.
    pub fn entry(&self, provider: &str, id: &str) -> Option<ModelEntry> {
        self.model(provider, id).map(|model| entry(id, model))
    }

    /// Model `id` as a host the catalog does not know names it, when the catalog has the model
    /// under any provider: by the whole id (a router's `vendor/model`), else by its vendor's
    /// own provider, else, with no vendor named, by the bare id. The entry keeps the host's id.
    pub fn known(&self, id: &str) -> Option<ModelEntry> {
        let (model, marked) = self.find(id)?;
        let mut entry = entry(id, model);
        // A vendor's model under its bare id is marked as under the router's.
        entry.marks = entry.marks || marked;
        Some(entry)
    }

    /// The model [`Catalog::known`] finds for `id`, itself: what a host that says no cost is
    /// priced by.
    pub fn anywhere(&self, id: &str) -> Option<&Model> {
        self.find(id).map(|(model, _)| model)
    }

    /// The model a host's `id` names, as [`Catalog::known`] says, and whether its provider's
    /// models take cache marks.
    fn find(&self, id: &str) -> Option<(&Model, bool)> {
        let under = self.under().into_iter().flat_map(|u| u.providers.keys());
        let providers: Vec<&str> = (self.providers.keys().chain(under))
            .map(String::as_str)
            .collect();
        let has = |provider: &str, id: &str| self.model(provider, id).filter(|m| m.usable());
        let anywhere = |id: &str| providers.iter().find_map(|p| Some((*p, has(p, id)?)));
        let (provider, model) = anywhere(id).or_else(|| match id.split_once('/') {
            Some((vendor, bare)) => Some((vendor, has(vendor, bare)?)),
            None => None,
        })?;
        Some((model, takes_marks(&format!("{provider}/"))))
    }

    /// The catalog's own providers as a document to keep, cut down to those llx can call, their
    /// chat models and the decision models.
    pub(crate) fn kept(&self) -> String {
        let keep = |model: &Model| model.usable() || model.decides();
        let kept: BTreeMap<&String, provider::Kept> = (self.providers.iter())
            .filter_map(|(id, provider)| Some((id, provider.kept(keep)?)))
            .collect();
        serde_json::to_string(&kept).unwrap_or_default()
    }
}

/// Whether llx can call `model` over `protocol`: usable, at a fixed address.
fn calls(model: &Model, protocol: &str) -> bool {
    model.usable() && model.address(protocol).is_some()
}

fn entry(id: &str, model: &Model) -> ModelEntry {
    // A model that says nothing of reasoning takes no level, and starts at `Off`.
    let reasoning = model.capabilities.reasoning.as_ref();
    let efforts = reasoning.map_or_else(Vec::new, efforts);
    let limit = model.limit.as_ref();
    ModelEntry {
        id: id.to_string(),
        name: model.name.clone(),
        default: reasoning.map_or(Effort::Off, |reasoning| default(reasoning, &efforts)),
        efforts,
        context: limit.and_then(|l| l.input.or(l.context)).unwrap_or(0),
        output: limit.and_then(|l| l.output).unwrap_or(0),
        marks: takes_marks(id),
    }
}

/// The host an address names (`api.acme.dev`, with its port when it has one), in lower case.
fn authority(url: &str) -> Option<String> {
    let host = url.split_once("://")?.1.split('/').next()?;
    (!host.is_empty()).then(|| host.to_ascii_lowercase())
}

/// Whether model `id` caches a prompt only where told to: Anthropic and Qwen take
/// `cache_control` breakpoints (OpenRouter's prompt-caching guide); OpenAI, DeepSeek, Grok,
/// Moonshot, Gemini (2.5 and later, where OpenRouter keeps only the last mark and bills each as a
/// write) and the rest cache a repeated start on their own. The catalog's `cache.explicit` also
/// covers other mechanisms (OpenAI's own breakpoint field), so it cannot say this; ids name the
/// vendor first, and that is what is read, here beside the data, not in a provider (A4).
pub fn takes_marks(id: &str) -> bool {
    // `~vendor/…-latest`: OpenRouter's alias of the vendor's newest model.
    let id = id.trim_start_matches('~');
    ["anthropic/", "qwen/"]
        .iter()
        .any(|vendor| id.starts_with(vendor))
}

/// The levels a host takes for a model, lowest first (MODELS.md, reasoning controls).
fn efforts(reasoning: &Reasoning) -> Vec<Effort> {
    if !reasoning.supported {
        return vec![];
    }
    let mut levels: Vec<Effort> = reasoning
        .effort
        .iter()
        .filter_map(|name| Effort::named(name))
        .collect();
    if reasoning.toggle == Some(true) {
        levels.push(Effort::Off);
        if reasoning.effort.is_empty() {
            levels.push(Effort::Medium);
        }
    }
    if let Some(budget) = &reasoning.budget {
        levels.extend([Effort::Low, Effort::Medium, Effort::High]);
        if budget.min.unwrap_or(0) <= 0 {
            levels.push(Effort::Off);
        }
    }
    levels.sort();
    levels.dedup();
    levels
}

/// Where a model starts: the host's own default, else medium or the nearest below, else the
/// lowest level it takes.
fn default(reasoning: &Reasoning, efforts: &[Effort]) -> Effort {
    let stated = reasoning
        .default
        .as_ref()
        .and_then(|d| match (d.kind.as_str(), &d.value) {
            ("effort", Value::String(name)) => Effort::named(name),
            ("toggle", Value::Bool(false)) => Some(Effort::Off),
            _ => None,
        });
    if let Some(stated) = stated.filter(|level| efforts.contains(level)) {
        return stated;
    }
    let below = efforts
        .iter()
        .rev()
        .find(|e| **e <= Effort::Medium && **e != Effort::Off);
    below
        .or_else(|| efforts.first())
        .copied()
        .unwrap_or(Effort::Off)
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
//! A provider as the catalog lists it: its name and key variables read with the document, each of
//! its models decoded the first time it is asked for. A refreshed catalog lists thousands of
//! models and a run uses a handful, so reading it is an index of raw JSON, not a decode of all of
//! it (a start of 50 ms and 60 MB for nothing).

use std::collections::BTreeMap;
use std::sync::OnceLock;

use serde::{Deserialize, Serialize};
use serde_json::value::RawValue;

use crate::types::Model;

/// A provider, as the v2 API publishes it.
#[derive(Debug, Deserialize)]
pub struct Provider {
    name: String,
    #[serde(default)]
    env: Vec<String>,
    /// Its models as the document has them: one that does not read as a model is left out when
    /// it is asked for, not the whole catalog.
    #[serde(default)]
    models: BTreeMap<String, Slot>,
}

impl Provider {
    /// What the person reads.
    pub fn name(&self) -> &str {
        &self.name
    }

    /// The environment variables its key is read from.
    pub fn env(&self) -> &[String] {
        &self.env
    }

    /// Its model `id`, when it has one that reads as a model.
    pub fn model(&self, id: &str) -> Option<&Model> {
        self.models.get(id)?.get()
    }

    /// Its models that read as models, by id; each decoded as the iteration reaches it.
    pub fn models(&self) -> impl Iterator<Item = (&str, &Model)> {
        let slots = self.models.iter();
        slots.filter_map(|(id, slot)| Some((id.as_str(), slot.get()?)))
    }

    /// It as a document to keep, with only the models `keep` takes; `None` when it takes none.
    pub(crate) fn kept(&self, keep: impl Fn(&Model) -> bool) -> Option<Kept<'_>> {
        let models: BTreeMap<&str, &Model> = self.models().filter(|(_, m)| keep(m)).collect();
        (!models.is_empty()).then(|| Kept {
            name: &self.name,
            env: &self.env,
            models,
        })
    }
}

/// A provider as a refresh keeps it, in the document's own shape.
#[derive(Serialize)]
pub(crate) struct Kept<'a> {
    name: &'a str,
    env: &'a [String],
    models: BTreeMap<&'a str, &'a Model>,
}

/// A model as the document has it, and what it reads as once asked (boxed: a slot never asked
/// for costs a pointer, not a model's size).
#[derive(Debug, Deserialize)]
#[serde(from = "Box<RawValue>")]
struct Slot {
    raw: Box<RawValue>,
    model: OnceLock<Option<Box<Model>>>,
}

impl From<Box<RawValue>> for Slot {
    fn from(raw: Box<RawValue>) -> Self {
        Self {
            raw,
            model: OnceLock::new(),
        }
    }
}

impl Slot {
    fn get(&self) -> Option<&Model> {
        let read = || serde_json::from_str(self.raw.get()).ok();
        self.model.get_or_init(read).as_deref()
    }
}

#[cfg(test)]
#[path = "provider_tests.rs"]
mod tests;
//! Where the catalog comes from: the files built in, and over them models.dev's published v2 API
//! as last fetched (`<config>/models.json`, cut down to what llx reads). A refresh asks
//! models.dev at most once an hour, with the ETag it last had, so an unchanged catalog costs no
//! body (a changed one is about 800 KB gzipped); a failed one changes nothing. A day was too
//! long: a model released in the morning was missing until the next. Nothing waits on the
//! network: the app refreshes in the background, and what it fetches is read at the next [`load`].

use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use provider_kit::http::{Reply, Web};
use provider_kit::{App, store};

use crate::Catalog;

/// The v2 API: resolved, with every model's APIs and reasoning defaults (MODELS.md).
const URL: &str = "https://models.dev/experimental/v2.0/api.json";
/// How old the fetched catalog may be before it is asked for again.
const STALE: Duration = Duration::from_secs(3600);
const TIMEOUT: Duration = Duration::from_secs(30);

fn paths(app: App) -> Option<(PathBuf, PathBuf)> {
    Some((
        store::path(app, "models.json")?,
        store::path(app, "models.etag")?,
    ))
}

/// The catalog: the built-in one, under the last fetched one when there is one (and read only
/// for a provider that one lacks).
pub fn load(app: App) -> Catalog {
    let fetched = paths(app)
        .and_then(|(cache, _)| store::read(&cache))
        .and_then(|text| Catalog::parse(&text).ok());
    match fetched {
        Some(fetched) => fetched.over_built_in(),
        None => Catalog::built_in(),
    }
}

/// When the fetched catalog was last written (or found unchanged); `None` when there is none.
pub fn written(app: App) -> Option<SystemTime> {
    modified(&paths(app)?.0)
}

/// When `path` was last written; `None` when it cannot be told.
fn modified(path: &Path) -> Option<SystemTime> {
    std::fs::metadata(path)
        .and_then(|meta| meta.modified())
        .ok()
}

/// Ask models.dev for its catalog when the one fetched last is an hour old; whether a new one
/// was kept.
pub fn refresh(app: App) -> Result<bool, String> {
    let (cache, etag_path) = paths(app).ok_or("no config directory")?;
    settle(&cache, &etag_path, |etag| {
        let headers: Vec<_> = etag
            .map(|etag| ("If-None-Match", etag))
            .into_iter()
            .collect();
        let web = Web::new(app, TIMEOUT);
        web.get(URL, &headers).map_err(|error| error.to_string())
    })
}

/// A refresh of `cache`, with what `fetch` answers when asked (with the ETag to send, if any).
fn settle(
    cache: &Path,
    etag_path: &Path,
    fetch: impl FnOnce(Option<&str>) -> Result<Reply, String>,
) -> Result<bool, String> {
    let fresh = modified(cache)
        .and_then(|at| SystemTime::now().duration_since(at).ok())
        .is_some_and(|age| age < STALE);
    if fresh {
        return Ok(false);
    }
    // The ETag stands for the copy kept: one that does not read (cut short) is asked for whole.
    let whole = store::read(cache).is_some_and(|text| Catalog::parse(&text).is_ok());
    let etag = store::read(etag_path).filter(|_| whole);
    let reply = fetch(etag.as_deref())?;
    match reply.status {
        // Unchanged: the copy is as new as models.dev's, for another hour.
        304 => {
            let file = std::fs::File::options().append(true).open(cache);
            let renewed = file.and_then(|file| file.set_modified(SystemTime::now()));
            renewed.map_err(|error| error.to_string())?;
            Ok(false)
        }
        200 => {
            let catalog = Catalog::parse(&reply.body)?;
            store::save(cache, &catalog.kept()).map_err(|error| error.to_string())?;
            let tag = reply.header("etag").unwrap_or("");
            store::save(etag_path, tag).map_err(|error| error.to_string())?;
            Ok(true)
        }
        status => Err(format!("models.dev answered {status}")),
    }
}

#[cfg(test)]
#[path = "source_tests.rs"]
mod tests;
//! How a host's chat completions turn a model's thinking on and off, where it takes a field of
//! its own for that (its docs, noted in `data/providers/*/provider.toml`): Z.ai, Kimi K2.x and
//! DeepSeek `thinking.type`, Qwen at DashScope `enable_thinking`. A level by name
//! (`reasoning_effort`) is ignored there, or refused, where the model names none, or names no
//! `none`; any other host is sent the level by name.

use crate::Catalog;

/// The field a host turns thinking on and off with.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Toggle {
    /// `thinking: {"type": "enabled" | "disabled"}`.
    Thinking,
    /// `enable_thinking: true | false`.
    EnableThinking,
}

/// How a model's level goes out over chat completions.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Switch {
    /// Every level by name (`none` is off).
    Named,
    /// On and off by the toggle alone: the model names no level.
    Toggled(Toggle),
    /// Its levels by name, off by the toggle: it names no `none`.
    NamedOrOff(Toggle),
}

/// The hosts whose chat completions take a toggle of their own.
fn toggle(provider: &str) -> Option<Toggle> {
    match provider {
        "zai" | "moonshotai" | "deepseek" => Some(Toggle::Thinking),
        "alibaba" => Some(Toggle::EnableThinking),
        _ => None,
    }
}

impl Catalog {
    /// How `provider`'s model `id` is sent its level over chat completions.
    pub fn switch(&self, provider: &str, id: &str) -> Switch {
        let reasoning = self
            .model(provider, id)
            .and_then(|m| m.capabilities.reasoning.as_ref());
        let (Some(toggle), Some(reasoning)) = (toggle(provider), reasoning) else {
            return Switch::Named;
        };
        // A model that cannot be turned off is sent its levels by name, as any other.
        if reasoning.toggle != Some(true) && reasoning.budget.is_none() {
            return Switch::Named;
        }
        let names = &reasoning.effort;
        match (names.is_empty(), names.iter().any(|name| name == "none")) {
            (true, _) => Switch::Toggled(toggle),
            (false, true) => Switch::Named,
            (false, false) => Switch::NamedOrOff(toggle),
        }
    }
}
//! The catalog's types: a model as models.dev's v2 API publishes it, and what its facts say
//! (usable, its price, its address). `build.rs` includes this file by path to cut the built-in
//! files as a fetched catalog is cut, so it uses std, serde and serde_json alone, nothing of the
//! crate.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};
use serde_json::Value;

/// A model one provider serves, resolved: the lab's facts with the host's own over them. Only
/// what llx reads is kept.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Model {
    pub name: String,
    /// `chat` unless said.
    #[serde(rename = "type", default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub release_date: Option<String>,
    /// `alpha`, `beta` or `deprecated`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub status: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub modalities: Option<Modalities>,
    #[serde(default)]
    pub capabilities: Capabilities,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub limit: Option<Limit>,
    /// USD per million tokens: `text.input.price`, `text.input.cache.read`, `text.output.price`.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost: Option<Value>,
    /// The APIs it is served through, by protocol, in order of preference.
    #[serde(default)]
    pub api: BTreeMap<String, Api>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Modalities {
    #[serde(default)]
    pub output: Vec<String>,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Capabilities {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tools: Option<Tools>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub reasoning: Option<Reasoning>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Tools {
    pub supported: bool,
    /// The kinds of free-text tool it takes: `text`, `lark`, `regex` (the last two hold the text to
    /// a grammar).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub freeform: Vec<String>,
}

/// How this host lets a caller control the model's reasoning.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Reasoning {
    #[serde(default)]
    pub supported: bool,
    /// On and off by a request field.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub toggle: Option<bool>,
    /// Graded levels, low to high (`none` is off).
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub effort: Vec<String>,
    /// A reasoning-token budget, and its least value.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub budget: Option<Budget>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub default: Option<ReasoningDefault>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Budget {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub min: Option<i64>,
}

/// Where the model starts when no level is asked for.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct ReasoningDefault {
    #[serde(rename = "type")]
    pub kind: String,
    pub value: Value,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Limit {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub context: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub input: Option<u64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub output: Option<u64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Api {
    pub base_url: String,
    /// What the model takes through this API where it differs from the model's own.
    #[serde(default, skip_serializing_if = "ApiCapabilities::is_empty")]
    pub capabilities: ApiCapabilities,
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ApiCapabilities {
    #[serde(default)]
    pub tools: ApiTools,
}

impl ApiCapabilities {
    fn is_empty(&self) -> bool {
        self.tools.freeform.is_empty()
    }
}

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct ApiTools {
    /// As [`Tools::freeform`], for this API alone.
    #[serde(default)]
    pub freeform: Vec<String>,
}

impl Model {
    /// A decision model (typed answers, no text), as `llx decide` uses.
    pub(crate) fn decides(&self) -> bool {
        self.kind.as_deref() == Some("decision") && self.status.as_deref() != Some("deprecated")
    }

    /// What llx can work with: a chat model that calls tools, writes text, is not deprecated.
    pub(crate) fn usable(&self) -> bool {
        self.kind.as_deref().unwrap_or("chat") == "chat"
            && self
                .capabilities
                .tools
                .as_ref()
                .is_some_and(|t| t.supported)
            && self
                .modalities
                .as_ref()
                .is_some_and(|m| m.output.iter().any(|o| o == "text"))
            && self.status.as_deref() != Some("deprecated")
    }

    /// What one request costs, in US dollars, from the catalog's prices: uncached input at the
    /// input price, input read from the cache at the cache-read price and input written to it at
    /// the cache-write price (each else the input price), output at the output price; the
    /// long-context band by this request's input.
    pub fn price(&self, input: u64, cached: u64, written: u64, output: u64) -> Option<f64> {
        let text = self.cost.as_ref()?.get("text")?;
        let rates = |side: &str| {
            let base = text.get(side)?;
            // The last band this request's input reaches, else the base prices.
            let band = base
                .get("overrides")
                .and_then(Value::as_array)
                .and_then(|bands| {
                    bands.iter().rev().find(|band| {
                        let at = |key| band.pointer(&format!("/when/context/{key}"))?.as_u64();
                        at("gt").is_some_and(|gt| input > gt)
                            || at("gte").is_some_and(|ge| input >= ge)
                    })
                });
            let price = |key: &str| {
                band.and_then(|b| b.pointer(key))
                    .or_else(|| base.pointer(key))?
                    .as_f64()
            };
            // A write's price is one number, or one for each time a write is kept: the
            // shortest (five minutes) is what a mark asks for.
            let write = price("/cache/write").or_else(|| price("/cache/write/5m"));
            Some((price("/price")?, price("/cache/read"), write))
        };
        let (input_price, read_price, write_price) = rates("input")?;
