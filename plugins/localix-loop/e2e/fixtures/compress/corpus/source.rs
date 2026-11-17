//! A schema compiled once into nodes, so a check reads no keyword: each schema object a node of
//! what it asks, read by the draft the document names (`draft.rs`), each `$ref` the node it lands
//! on (`index.rs`), compiled once however often it is named; one that points at itself is a cycle
//! the check counts. What this check cannot hold data to is noted, never dropped unsaid.

mod containers;
mod evaluated;
mod flatten;
mod keywords;
mod kinds;
mod leaves;
mod read;
pub(crate) mod tags;
mod unions;

use std::collections::HashMap;

use serde_json::Value;

use crate::draft::Draft;
use crate::format;
use crate::hash::Table;
use crate::index::Index;
use crate::node::{HAS_KIND, Id, Lane, Node, Quick, Rules, kind_of};
use crate::number::Divisor;
use crate::uri::{self, BASE};
use crate::validate::lanes::way;

use keywords::{count, limits, types};
use read::Keywords;

/// A schema compiled: its nodes (the root's the first), its patterns' sources, and what it
/// does not check.
pub(crate) struct Compiled {
    pub(crate) nodes: Vec<Node>,
    pub(crate) patterns: Vec<Box<str>>,
    pub(crate) notes: Vec<&'static str>,
    pub(crate) draft: Draft,
}

/// `root` compiled, its references landing in it or in `documents`.
pub(crate) fn compile(root: &Value, documents: &[(String, Value)]) -> Compiled {
    let draft = Draft::of(root);
    let mut compiler = Compiler {
        draft,
        validation: draft < Draft::Nineteen || Index::validates(root, documents, draft),
        root,
        documents,
        index: None,
        nodes: vec![],
        unions: false,
        refs: HashMap::new(),
        patterns: vec![],
        notes: vec![],
    };
    compiler.node(root, BASE);
    tags::mark(&mut compiler.nodes);
    kinds::fold(&mut compiler.nodes);
    evaluated::settle(&mut compiler.nodes);
    flatten::settle(&mut compiler.nodes, !compiler.refs.is_empty());
    // Now that every node says what it is: the way a quick walk takes through each (a
    // union of names is told by its list inside its own way, found next).
    for node in &mut compiler.nodes {
        if let Node::Rules(rules) = node {
            rules.way = Quick(way(rules));
        }
    }
    if compiler.unions {
        unions::settle(&mut compiler.nodes);
        // A union now told by its list goes by the way for that.
        for node in &mut compiler.nodes {
            if let Node::Rules(rules) = node
                && rules.listed.is_some()
            {
                rules.way = Quick(way(rules));
            }
        }
    }
    Compiled {
        nodes: compiler.nodes,
        patterns: compiler.patterns,
        notes: compiler.notes,
        draft,
    }
}

/// One pass over the built nodes (`tags::mark`, `kinds::fold`, `evaluated::settle`): what
/// `find` finds in each node's rules, all found before `put` gives any of it, so the pass reads
/// the nodes as they stood. Whether it found any.
fn each<T>(
    nodes: &mut [Node],
    find: impl Fn(&[Node], &Rules) -> Option<T>,
    put: impl Fn(&mut Rules, T),
) -> bool {
    let found: Vec<(usize, T)> = (nodes.iter().enumerate())
        .filter_map(|(at, node)| match node {
            Node::Rules(rules) => find(nodes, rules).map(|it| (at, it)),
            Node::Any | Node::Never | Node::Types(..) => None,
        })
        .collect();
    let any = !found.is_empty();
    for (at, it) in found {
        if let Some(Node::Rules(rules)) = nodes.get_mut(at) {
            put(rules, it);
        }
    }
    any
}

struct Compiler<'j> {
    draft: Draft,
    /// Whether the validation vocabulary is in force (the metaschema's `$vocabulary`).
    validation: bool,
    root: &'j Value,
    documents: &'j [(String, Value)],
    /// Where a reference can land, built the first time one is read: a schema with no `$ref`
    /// (most of an agent's) is never walked for it.
    index: Option<Index<'j>>,
    nodes: Vec<Node>,
    /// Whether any node is a union and nothing else: only then are unions of names looked for.
    unions: bool,
    /// Each schema a `$ref` landed on, by its address: landed on again, it is the same node.
    refs: HashMap<usize, Id>,
    patterns: Vec<Box<str>>,
    notes: Vec<&'static str>,
}

impl<'j> Compiler<'j> {
    /// The index of the root and the documents, built on the first call.
    fn index(&mut self) -> &Index<'j> {
        let (root, documents, draft) = (self.root, self.documents, self.draft);
        self.index
            .get_or_insert_with(|| Index::build(root, documents, draft))
    }

    /// `schema`'s node, read with `base`; its place taken before what it holds is compiled, so a
    /// `$ref` inside it to itself finds it.
    fn node(&mut self, schema: &'j Value, base: &str) -> Id {
        let id = self.nodes.len();
        self.nodes.push(Node::Any);
        let node = match schema {
            Value::Bool(false) => Node::Never,
            Value::Object(rules) => {
                let k = Keywords::of(rules, self.draft);
                let alone = (k.only_type()).filter(|_| self.validation);
                match alone.and_then(keywords::alone) {
                    Some((types, names)) => Node::Types(types, names),
                    // `{}`, or a description and no more, is `true`: no rules to walk.
                    None if k.silent() => Node::Any,
                    None => Node::Rules(Box::new(self.rules(&k, base))),
                }
            }
            Value::Bool(true) | Value::Null | Value::Number(_) | Value::String(_) => Node::Any,
            Value::Array(_) => Node::Any,
        };
        if let Some(slot) = self.nodes.get_mut(id) {
            *slot = node;
        }
        id
    }

    fn note(&mut self, what: &'static str) {
        if !self.notes.contains(&what) {
            self.notes.push(what);
        }
    }

    /// The node a reference lands on, compiled once; none (noted) where it lands outside the
    /// document.
    fn reference(&mut self, text: &str, base: &str) -> Option<Id> {
        let Some((target, landed)) = self.index().find(&uri::resolve(base, text)) else {
            self.note("$ref outside the schema");
            return None;
        };
        let address = std::ptr::from_ref(target) as usize;
        if let Some(id) = self.refs.get(&address) {
            return Some(*id);
        }
        self.refs.insert(address, self.nodes.len());
        Some(self.node(target, &landed))
    }

    fn many(&mut self, schemas: Option<&'j Value>, base: &str) -> Box<[Id]> {
        let schemas = schemas
            .and_then(Value::as_array)
            .map_or(&[][..], Vec::as_slice);
        schemas
            .iter()
            .map(|schema| self.node(schema, base))
            .collect()
    }

    fn pattern(&mut self, source: &str) -> usize {
        match self.patterns.iter().position(|known| **known == *source) {
            Some(place) => place,
            None => {
                self.patterns.push(source.into());
                self.patterns.len() - 1
            }
        }
    }

    fn rules(&mut self, k: &Keywords<'j>, base: &str) -> Rules {
        let draft = self.draft;
        let referred = k.reference.and_then(Value::as_str);
        // Up to draft 7, a `$ref` is the whole schema: what is beside it, its id too, is not read.
        if let (Some(text), true) = (referred, draft.ref_alone()) {
            // The node is its target and nothing else: an alias, as a `$ref` alone is later.
            let reference = self.reference(text, base);
            return Rules {
                reference,
                alias: reference,
                ..Rules::default()
            };
        }
        let id = k.id.and_then(Value::as_str);
        let resolved = id.map(|id| uri::split(&uri::resolve(base, id)).0.to_string());
        let base = resolved
            .as_deref()
            .filter(|base| !base.is_empty())
            .unwrap_or(base);
        // `$dynamicRef` is read even beside a `$ref`, so what it cannot hold to is noted.
        let dynamic = self.dynamic(k);
        let reference = referred
            .or(dynamic)
            .and_then(|text| self.reference(text, base));
        let (types, type_names) = types(k.kind);
        let condition = k.when.map(|when| {
            let when = self.node(when, base);
            let then = k.then.map(|schema| self.node(schema, base));
            (
                when,
                then,
                k.otherwise.map(|schema| self.node(schema, base)),
            )
        });
        let options = k.options.filter(|options| options.is_array()).cloned();
        let listed = options.as_ref().and_then(Value::as_array);
        let table = listed.and_then(|o| Table::of(o));
        let option_kinds = (listed.into_iter().flatten()).fold(0, |all, o| all | kind_of(o, false));
        let format = k.format.and_then(Value::as_str);
        if format.is_some_and(format::unchecked) {
            self.note("format");
        }
        let pattern = k.pattern.and_then(Value::as_str).map(|p| self.pattern(p));
        let mut built = Rules {
            has: 0,
            reference,
            types,
            type_names,
            table,
            option_kinds,
            options,
            constant: k.constant.cloned(),
            all_of: self.many(k.all_of, base),
            any_of: self.many(k.any_of, base),
            one_of: self.many(k.one_of, base),
            not: k.not.map(|schema| self.node(schema, base)),
            condition,
            limits: limits(k, draft),
            multiple: match k.multiple_of {
                Some(Value::Number(m)) => Some(Divisor::new(m)),
                Some(_) | None => None,
            },
            min_length: count(k.min_length),
            max_length: count(k.max_length),
            pattern,
            format: format.and_then(|name| {
                let hostnames = match draft {
                    Draft::Four | Draft::Six => format::Hostnames::Rfc1123,
                    Draft::Seven | Draft::Nineteen | Draft::Twenty => format::Hostnames::Idna,
                };
                Some((name.into(), format::resolve(name, hostnames)?))
            }),
            array: self.arrays(k, base),
            object: self.objects(k, base),
            unevaluated_fields: k.unevaluated_properties.map(|s| self.node(s, base)),
            unevaluated_items: k.unevaluated_items.map(|s| self.node(s, base)),
            // The rest is set once every node is built: `tags::mark`, `kinds::fold`,
            // `evaluated::settle`.
            ..Rules::default()
        };
        built.has = built.groups();
        if !self.validation {
            built.without_validation();
        }
        // A schema that is only a `$ref` (a description beside it asks nothing) is its target:
        // no group bit, so no `enum` or `const` either (`HAS_KIND`).
        built.alias = (built.has == 0).then_some(built.reference).flatten();
        built.only_types = (built.has == HAS_KIND
            && built.reference.is_none()
            && built.options.is_none()
            && built.constant.is_none())
        .then_some(built.types)
        .flatten();
        // Known from the node alone: a union folded later (`kinds::fold`) is checked by its
        // types first, so a leaf found here is never asked of it.
        built.leaf = leaves::leaf(&built);
        built.lane = leaves::lane(&built);
        self.unions |= matches!(built.lane, Lane::Union | Lane::Both);
        built
    }

    /// `$dynamicRef` (2020-12) or `$recursiveRef` (2019-09), read as the plain reference it is
    /// while one resource gives its anchor; past that, noted as not checked here.
    fn dynamic(&mut self, k: &Keywords<'j>) -> Option<&'j str> {
        let text = k.dynamic.and_then(Value::as_str)?;
        let many = match self.draft {
            Draft::Twenty => {
                let name = uri::split(text).1;
                self.index().dynamic.get(name).copied().unwrap_or(0) > 1
            }
            Draft::Nineteen => self.index().recursive > 1,
            Draft::Four | Draft::Six | Draft::Seven => return None,
        };
        if many {
            self.note("$dynamicRef across resources");
        }
        Some(text)
    }
}
//! The keywords of arrays and objects compiled, as the draft spells them: `items` a list with
//! `additionalItems` before 2020-12 (and taken so in 2020-12 too, where an LLM's schema often
//! writes it), `prefixItems` in 2020-12; `dependencies` before 2019-09 split by what it holds.

use serde_json::Value;

use super::Compiler;
use super::keywords::count;
use super::read::Keywords;
use crate::node::{Arrays, Extra, Id, Node, Objects, Property, Required};

impl<'j> Compiler<'j> {
    pub(super) fn arrays(&mut self, k: &Keywords<'j>, base: &str) -> Option<Box<Arrays>> {
        if !k.of_arrays(self.draft) {
            return None;
        }
        let (prefix, rest) = match (k.prefix_items, k.items) {
            (Some(prefix @ Value::Array(_)), rest) => (Some(prefix), rest),
            (None | Some(_), Some(prefix @ Value::Array(_))) => (Some(prefix), k.additional_items),
            (None | Some(_), rest) => (None, rest),
        };
        let contains = k.contains.map(|schema| {
            let (least, most) = (count(k.min_contains), count(k.max_contains));
            (self.node(schema, base), least.unwrap_or(1), most)
        });
        Some(Box::new(Arrays {
            prefix: self.many(prefix, base),
            rest: rest.map(|schema| self.node(schema, base)),
            min_items: count(k.min_items),
            max_items: count(k.max_items),
            unique: k.unique_items == Some(&Value::Bool(true)),
            contains,
        }))
    }

    /// `properties` in the order of their names, each with its bit in `required`, and
    /// `patternProperties` as each pattern's place and node.
    fn named(&mut self, k: &Keywords<'j>, base: &str) -> (Vec<Property>, Vec<(usize, Id)>) {
        let wanted = listed(k.required);
        let bit = |name: &str| {
            let place = wanted.clone().position(|field| field == name);
            place
                .filter(|place| *place < 64)
                .map_or(0, |place| 1 << place)
        };
        let named = k.properties.and_then(Value::as_object);
        let mut properties = Vec::with_capacity(named.map_or(0, serde_json::Map::len));
        for (name, schema) in named.into_iter().flatten() {
            // What its node asks is told once every node is built (`flatten::settle`).
            properties.push(Property {
                name: name.as_str().into(),
                id: self.node(schema, base),
                bit: bit(name),
                types: 0,
            });
        }
        let mut patterns = vec![];
        for (source, schema) in k
            .pattern_properties
            .and_then(Value::as_object)
            .into_iter()
            .flatten()
        {
            // A pattern that is one whole name (`^name$`) is a property of that name, found as
            // one and not tried against every field; unless a property has the name already.
            match crate::pattern::exact(source)
                .filter(|name| !properties.iter().any(|p| *p.name == **name))
            {
                Some(name) => properties.push(Property {
                    id: self.node(schema, base),
                    bit: bit(&name),
                    types: 0,
                    name: name.into(),
                }),
                None => {
                    let place = self.pattern(source);
                    patterns.push((place, self.node(schema, base)));
                }
            }
        }
        // In order, as a data object's fields come: a walk meets both in one pass.
        properties.sort_unstable_by(|a, b| a.name.cmp(&b.name));
        (properties, patterns)
    }

    pub(super) fn objects(&mut self, k: &Keywords<'j>, base: &str) -> Option<Box<Objects>> {
        if !k.of_objects() {
            return None;
        }
        let wanted = listed(k.required);
        let (properties, patterns) = self.named(k, base);
        let required: Box<[Required]> = (wanted)
            .map(
                |field| match properties.binary_search_by(|p| (*p.name).cmp(field)) {
                    Ok(at) => Required::Property(at),
                    Err(_) => Required::Other(field.into()),
                },
            )
            .collect();
        let bits = properties.iter().fold(0, |all, p| all | p.bit);
        let all_named = required.len() <= 64 && bits.count_ones() as usize == required.len();
        let extra = match k.additional_properties {
            None => Extra::Absent,
            Some(Value::Bool(true)) => Extra::Allowed,
            Some(Value::Bool(false)) => Extra::Refused,
            Some(schema) => match self.node(schema, base) {
                // A schema that allows anything is `true`: no field is held to it.
                id if matches!(self.nodes.get(id), Some(Node::Any)) => Extra::Allowed,
                id => Extra::Checked(id),
            },
        };
        let (mut dependent, mut dependent_schemas) = (vec![], vec![]);
        let deps = [k.dependent_required, k.dependent_schemas, k.dependencies];
        for (name, need) in deps
            .into_iter()
            .flatten()
            .filter_map(Value::as_object)
            .flatten()
        {
            match need {
                Value::Array(_) => {
                    let needs = listed(Some(need)).map(Into::into).collect();
                    dependent.push((name.as_str().into(), needs));
                }
                Value::Object(_) | Value::Bool(_) => {
                    dependent_schemas.push((name.as_str().into(), self.node(need, base)));
                }
                Value::Null | Value::Number(_) | Value::String(_) => {}
            }
        }
        let min_fields = count(k.min_properties);
        let max_fields = count(k.max_properties);
        let closing = min_fields.is_some()
            || max_fields.is_some()
            || !dependent.is_empty()
            || !dependent_schemas.is_empty();
        let names = k.property_names.map(|schema| self.node(schema, base));
        let ordered = names.is_none() && patterns.is_empty();
        let lookup = crate::hash::Names::of(&properties);
        let known = properties.len();
        // Fewer fields than these find each among the properties: a quarter of many
        // properties (by hash), one or two against a few more (each compared).
        let least = match (&lookup, known) {
            (Some(_), _) => known.div_ceil(4),
            (None, 5..) => 3,
            (None, 3..=4) => 2,
            (None, 0..=2) => 0,
        };
        // An object that looks at no other field, given four times its properties in
        // fields, looks each property up.
        let open = matches!(extra, Extra::Absent | Extra::Allowed);
        let most = if open && known > 0 {
            known.saturating_mul(4) - 1
        } else {
            usize::MAX
        };
        Some(Box::new(Objects {
            closing,
            simple: ordered && !closing,
            ordered,
            lookup,
            in_order: (least, most.saturating_sub(least)),
            required,
            properties: properties.into_boxed_slice(),
            required_bits: all_named.then_some(bits),
            patterns: patterns.into_boxed_slice(),
            extra,
            extra_types: 0,
            branches: Box::default(),
            named: Box::default(),
            names,
            min_fields,
            max_fields,
            dependent: dependent.into_boxed_slice(),
            dependent_schemas: dependent_schemas.into_boxed_slice(),
        }))
    }
}

/// The strings a list holds (`required`, an entry of `dependentRequired`), in order.
fn listed(list: Option<&Value>) -> impl Iterator<Item = &str> + Clone {
    let list = list
        .and_then(Value::as_array)
        .map_or(&[][..], Vec::as_slice);
    list.iter().filter_map(Value::as_str)
}
//! What `unevaluatedProperties` and `unevaluatedItems` find looked at whatever the data: where
//! the schema itself, or what it applies to every value it allows (its `$ref`s, its `allOf`,
//! theirs in turn), takes every field (`additionalProperties`, a nested
//! `unevaluatedProperties`) or every item (`items` past the prefix, a nested
//! `unevaluatedItems`), nothing is left unevaluated, and the walk need not work it out. The
//! walk marks those parts whatever they find (`validate/unevaluated.rs`), so this is the same
//! answer, known as the schema compiles.

use super::each;
use crate::node::{Node, Rules};

/// How deep `$ref`s and `allOf`s are followed: a loop of them settles nothing.
const DEPTH: usize = 16;

/// Which of a data value's parts are counted.
#[derive(Clone, Copy)]
enum Of {
    Fields,
    Items,
}

/// Each node that asks `unevaluated*` told whether its own parts take every field or item.
pub(crate) fn settle(nodes: &mut [Node]) {
    let settled = |nodes: &[Node], rules: &Rules| {
        let asks = rules.unevaluated_fields.is_some() || rules.unevaluated_items.is_some();
        asks.then(|| {
            let fields = takes_all(nodes, rules, Of::Fields, DEPTH, Asker::Itself);
            let items = takes_all(nodes, rules, Of::Items, DEPTH, Asker::Itself);
            (fields, items)
        })
    };
    each(nodes, settled, |rules, (fields, items)| {
        (rules.every_field_seen, rules.every_item_seen) = (fields, items);
    });
}

/// Whether a schema's own `unevaluated*` counts: not for the one that asks it, which is
/// working out what the rest looked at; yes for one it applies, which looks at everything.
#[derive(Clone, Copy, PartialEq, Eq)]
enum Asker {
    Itself,
    Applied,
}

/// Whether `rules`, or what they apply to every value, take every field or item of one.
fn takes_all(nodes: &[Node], rules: &Rules, of: Of, depth: usize, asker: Asker) -> bool {
    let nested = asker == Asker::Applied;
    let here = match of {
        Of::Fields => {
            (rules.object.as_ref()).is_some_and(|objects| objects.extra.applies())
                || (nested && rules.unevaluated_fields.is_some())
        }
        Of::Items => {
            (rules.array.as_ref()).is_some_and(|arrays| arrays.rest.is_some())
                || (nested && rules.unevaluated_items.is_some())
        }
    };
    here || depth > 0
        && (rules.reference.iter().chain(rules.all_of.iter())).any(|id| match nodes.get(*id) {
            Some(Node::Rules(applied)) => takes_all(nodes, applied, of, depth - 1, Asker::Applied),
            Some(Node::Any | Node::Never | Node::Types(..)) | None => false,
        })
}

#[cfg(test)]
#[path = "evaluated_tests.rs"]
mod tests;
//! Children named where they land, once every node is built: a field's or an item's schema that
//! is a `$ref` and nothing else (`Rules::alias`) is replaced, in the node that names it, by the
//! node the reference lands on, so the walk steps from a value straight to its schema, with no
//! node in between; and each property is told the types its node asks, where they are all it
//! asks (`Property::types`), now that unions of types are folded.

use crate::node::{ALL, Extra, Id, Node, Rules};

/// How many references in a row are followed: a longer chain, or one that turns on itself, is
/// left as it is, for the walk to count.
const CHAIN: usize = 8;

/// Every child of `nodes` named where it lands (where any node was `referred` to), and every
/// property told what its node asks.
pub(crate) fn settle(nodes: &mut [Node], referred: bool) {
    if referred {
        let lands: Vec<Id> = (0..nodes.len()).map(|id| landing(nodes, id)).collect();
        let land = |id: &mut Id| *id = lands.get(*id).copied().unwrap_or(*id);
        for node in nodes.iter_mut() {
            if let Node::Rules(rules) = node {
                children(rules, &land);
            }
        }
    }
    for at in 0..nodes.len() {
        let mut place = 0;
        while let Some(child) = property(nodes, at, place) {
            let types = told(nodes, child);
            if let Some(Node::Rules(rules)) = nodes.get_mut(at)
                && let Some(objects) = &mut rules.object
                && let Some(property) = objects.properties.get_mut(place)
            {
                property.types = types;
            }
            place += 1;
        }
        if let Some(extra) = extra(nodes, at) {
            let types = told(nodes, extra);
            if let Some(Node::Rules(rules)) = nodes.get_mut(at)
                && let Some(objects) = &mut rules.object
            {
                objects.extra_types = types;
            }
        }
    }
}

/// The node every field node `at` does not name is held to.
fn extra(nodes: &[Node], at: Id) -> Option<Id> {
    match nodes.get(at)? {
        Node::Rules(rules) => match rules.object.as_ref()?.extra {
            Extra::Checked(id) => Some(id),
            Extra::Absent | Extra::Allowed | Extra::Refused => None,
        },
        Node::Any | Node::Never | Node::Types(..) => None,
    }
}

/// Where node `id` lands: itself, or the end of the references it only is.
fn landing(nodes: &[Node], id: Id) -> Id {
    let mut at = id;
    for _ in 0..CHAIN {
        match nodes.get(at) {
            Some(Node::Rules(rules)) => match rules.alias {
                Some(next) => at = next,
                None => return at,
            },
            Some(Node::Any | Node::Never | Node::Types(..)) | None => return at,
        }
    }
    id
}

/// Every child `rules` hold a value inside the data to (a field's, an item's, a name), given
/// to `land`. A child held to the same value (`$ref`, `allOf`, `anyOf`, `not`, `if`) keeps its
/// reference: the walk counts those it follows with no step into the data, and a schema that
/// refers to itself ends there.
fn children(rules: &mut Rules, land: &impl Fn(&mut Id)) {
    let single = [&mut rules.unevaluated_fields, &mut rules.unevaluated_items];
    single.into_iter().flatten().for_each(land);
    if let Some(arrays) = &mut rules.array {
        (arrays.prefix.iter_mut())
            .chain(&mut arrays.rest)
            .for_each(land);
        if let Some((contains, _, _)) = &mut arrays.contains {
            land(contains);
        }
    }
    if let Some(objects) = &mut rules.object {
        (objects.properties.iter_mut()).for_each(|property| land(&mut property.id));
        (objects.patterns.iter_mut()).for_each(|(_, id)| land(id));
        objects.names.iter_mut().for_each(land);
        if let Extra::Checked(id) = &mut objects.extra {
            land(id);
        }
    }
}

/// The node of the property at `place` of node `at`.
fn property(nodes: &[Node], at: Id, place: usize) -> Option<Id> {
    match nodes.get(at)? {
        Node::Rules(rules) => Some(rules.object.as_ref()?.properties.get(place)?.id),
        Node::Any | Node::Never | Node::Types(..) => None,
    }
}

/// The types node `id` asks, where they are all it asks (every type for one that takes
/// anything): what a property is told of its node.
fn told(nodes: &[Node], id: Id) -> u8 {
    match nodes.get(id) {
        Some(Node::Rules(rules)) => rules.only_types.unwrap_or(0),
        Some(Node::Types(types, _)) => *types,
        Some(Node::Any) => ALL,
        Some(Node::Never) | None => 0,
    }
}

#[cfg(test)]
#[path = "flatten_tests.rs"]
mod tests;
//! Keywords read into a node's plain values: `type`'s bits, the number bounds as the draft says
//! them, counts and lists of names.

use serde_json::{Number, Value};

use crate::draft::Draft;
use crate::node::{ARRAY, BOOLEAN, INTEGER, NULL, NUMBER, OBJECT, STRING, TypeList, TypeNames};
use crate::number::Sign;
use crate::number::exact;

use super::read::Keywords;

/// `type` as a node of types alone: its bits and its names packed; none where a name is not a
/// type's, which only rules can keep for a message.
pub(super) fn alone(kind: &Value) -> Option<(u8, TypeList)> {
    let (bits, names) = types(Some(kind));
    match names {
        TypeNames::Packed(list) => Some((bits?, list)),
        TypeNames::Written(_) => None,
    }
}

/// `type`: its bits (every kind for a name it does not know, none for one that is not a name),
/// and its names.
pub(super) fn types(kind: Option<&Value>) -> (Option<u8>, TypeNames) {
    let listed = match kind {
        None => return (None, TypeNames::default()),
        Some(Value::Array(many)) => many.as_slice(),
        Some(one) => std::slice::from_ref(one),
    };
    let names = listed.iter().filter_map(Value::as_str);
    let bits = names.clone().fold(0, |all, name| {
        all | match name {
            "null" => NULL,
            "boolean" => BOOLEAN,
            "integer" => INTEGER,
            "number" => NUMBER | INTEGER,
            "string" => STRING,
            "array" => ARRAY,
            "object" => OBJECT,
            _ => u8::MAX,
        }
    });
    (Some(bits), TypeNames::of(names))
}

/// The number bounds, in the order a message says them: `minimum`, `exclusiveMinimum`, `maximum`,
/// `exclusiveMaximum`; in draft 4, `exclusiveMinimum: true` makes `minimum` strict instead.
pub(super) fn limits(k: &Keywords<'_>, draft: Draft) -> Box<[(Number, Sign)]> {
    if k.minimum.is_none()
        && k.maximum.is_none()
        && k.exclusive_minimum.is_none()
        && k.exclusive_maximum.is_none()
    {
        return Box::default();
    }
    let number = |value: Option<&Value>| match value {
        Some(Value::Number(n)) => Some(n.clone()),
        Some(_) | None => None,
    };
    let flag = |value: Option<&Value>| draft.flag_bounds() && value == Some(&Value::Bool(true));
    let low = match flag(k.exclusive_minimum) {
        true => Sign::Above,
        false => Sign::AtLeast,
    };
    let high = match flag(k.exclusive_maximum) {
        true => Sign::Below,
        false => Sign::AtMost,
    };
    let exclusive = |value: Option<&Value>| number(value).filter(|_| !draft.flag_bounds());
    [
        number(k.minimum).map(|m| (m, low)),
        exclusive(k.exclusive_minimum).map(|m| (m, Sign::Above)),
        number(k.maximum).map(|m| (m, high)),
        exclusive(k.exclusive_maximum).map(|m| (m, Sign::Below)),
    ]
    .into_iter()
    .flatten()
    .collect()
}

pub(super) fn count(value: Option<&Value>) -> Option<u64> {
    match value? {
        // A count written `2.0` is the count 2.
        Value::Number(n) => n.as_u64().or_else(|| {
            let whole = exact(n.as_f64()?)?;
            // A count past u64 is one no data reaches: the most there is.
            Some(u64::try_from(whole.max(0)).unwrap_or(u64::MAX))
        }),
        Value::Null | Value::Bool(_) | Value::String(_) | Value::Array(_) | Value::Object(_) => {
            None
        }
    }
}
//! Types alone, settled once the nodes are built: a `$ref` and nothing else asks the types of
//! what it lands on. Unions of types: an `anyOf` whose branches each ask only for types
//! (`{"type": "string"}`, a `$ref` to one, `true`) asks only for the union of them, and a `oneOf`
//! of such branches too, where no two share a type (a value then matches one of them at most: a
//! set that holds `number` holds `integer`, so an integer can match two only where two share a
//! bit). Such a union is given those types as its own (`Rules::only_types`), and the walk settles
//! it with one test of the value's kind; where the value fails, the walk reads the union whole,
//! so what it says is unchanged.

use super::each;
use crate::node::{ALL, HAS_ARRAY, HAS_COMBINED, HAS_KIND, Id, Items, Node, PlainArray, Rules};

/// How many `$ref`s that are only a `$ref` a branch is followed through.
const ALIASES: usize = 4;

/// Every union of types alone in `nodes` given its types, nested ones first; then every array
/// that asks only types and a count, its plan.
pub(crate) fn fold(nodes: &mut [Node]) {
    // A union of unions folds once its branches have, and an array of plain arrays is planned
    // once its items are: each round one level more.
    for _ in 0..nodes.len() {
        if !each(nodes, folded, |rules, types| rules.only_types = Some(types)) {
            break;
        }
    }
    for _ in 0..nodes.len() {
        if !each(nodes, plain, |rules, plan| rules.plain_array = Some(plan)) {
            break;
        }
    }
}

/// The plan of `rules`, where they are an array's that asks only its type, its count and a
/// type of its items.
fn plain(nodes: &[Node], rules: &Rules) -> Option<PlainArray> {
    let alone = rules.only_types.is_none()
        && rules.plain_array.is_none()
        && rules.has & !(HAS_KIND | HAS_ARRAY) == 0
        && rules.reference.is_none()
        && rules.options.is_none()
        && rules.constant.is_none()
        && rules.unevaluated_items.is_none();
    let arrays = rules.array.as_ref().filter(|arrays| {
        alone && arrays.prefix.is_empty() && !arrays.unique && arrays.contains.is_none()
    })?;
    Some(PlainArray {
        types: rules.types.unwrap_or(ALL),
        min: arrays.min_items.unwrap_or(0),
        max: arrays.max_items.unwrap_or(u64::MAX),
        items: match arrays.rest {
            Some(rest) => items(nodes, rest)?,
            None => Items::Types(ALL),
        },
    })
}

/// What the items `rest` asks are, where they are types alone or a planned array.
fn items(nodes: &[Node], rest: Id) -> Option<Items> {
    if let Some(types) = types(nodes, rest) {
        return Some(Items::Types(types));
    }
    let mut id = rest;
    for _ in 0..=ALIASES {
        match nodes.get(id)? {
            Node::Rules(rules) if rules.plain_array.is_some() => return Some(Items::Plain(id)),
            Node::Rules(rules) => id = rules.alias?,
            Node::Any | Node::Never | Node::Types(..) => return None,
        }
    }
    None
}

/// The types `rules` ask for alone, where they are a union of types not yet folded.
fn folded(nodes: &[Node], rules: &Rules) -> Option<u8> {
    // A `$ref` and nothing else asks what it lands on: the walk need not follow it to know.
    if rules.only_types.is_none()
        && let Some(target) = rules.alias
    {
        return types(nodes, target);
    }
    let alone = rules.only_types.is_none()
        && rules.has & !(HAS_COMBINED | HAS_KIND) == 0
        && rules.reference.is_none()
        && rules.options.is_none()
        && rules.constant.is_none()
        && rules.all_of.is_empty()
        && rules.not.is_none()
        && rules.condition.is_none();
    if !alone {
        return None;
    }
    let union = match (rules.any_of.is_empty(), rules.one_of.is_empty()) {
        (false, true) => {
            (rules.any_of.iter()).try_fold(0, |all, &id| Some(all | types(nodes, id)?))?
        }
        (true, false) => (rules.one_of.iter()).try_fold(0, |all: u8, &id| {
            let these = types(nodes, id)?;
            (all & these == 0).then_some(all | these)
        })?,
        (true, true) | (false, false) => return None,
    };
    Some(rules.types.map_or(union, |own| own & union))
}

/// The types branch `id` asks for, where that is all it asks.
fn types(nodes: &[Node], id: Id) -> Option<u8> {
    let mut id = id;
    for _ in 0..=ALIASES {
        match nodes.get(id)? {
            Node::Any => return Some(ALL),
            Node::Never => return Some(0),
            Node::Types(types, _) => return Some(*types),
            Node::Rules(rules) => match (rules.only_types, rules.alias) {
                (Some(types), _) => return Some(types),
                (None, Some(target)) => id = target,
                (None, None) => return None,
            },
        }
    }
    None
}

#[cfg(test)]
#[path = "kinds_tests.rs"]
mod tests;
//! The leaves the walk settles where it stands (`Walk::leaf_holds`), found as each node is
//! built: an `enum` of strings, an integer between bounds, a string of a length. With the nodes
//! of types alone, they are most of an agent's fields, so a valid one costs a comparison, not a
//! walk.

use serde_json::Value;

use crate::node::{
    BOOLEAN, Extra, HAS_ARRAY, HAS_COMBINED, HAS_KIND, HAS_NUMBER, HAS_OBJECT, HAS_STRING, INTEGER,
    Lane, Leaf, NULL, NUMBER, Rules, STRING,
};

/// What `rules` ask, where they are a leaf.
pub(super) fn leaf(rules: &Rules) -> Leaf {
    let plain = rules.reference.is_none()
        && rules.only_types.is_none()
        && rules.unevaluated_fields.is_none()
        && rules.unevaluated_items.is_none();
    let allows = |bits: u8| rules.types.is_none_or(|types| types & bits != 0);
    let kind_alone = rules.has & !HAS_KIND == 0;
    if !plain {
        return Leaf::Walked;
    }
    if let Some(known) = &rules.constant {
        // A number beside `integer` is left to the walk: whether `1.0` is the integer `1` is
        // the draft's to say. Beside `number`, or no type, every number equal to it is held.
        let kind = match known {
            Value::String(_) => STRING,
            Value::Bool(_) => BOOLEAN,
            Value::Null => NULL,
            Value::Number(_) => NUMBER,
            Value::Array(_) | Value::Object(_) => 0,
        };
        return match kind_alone && rules.options.is_none() && kind != 0 && allows(kind) {
            true => Leaf::Const,
            false => Leaf::Walked,
        };
    }
    if kind_alone && rules.options.is_some() && rules.option_kinds == STRING && allows(STRING) {
        return Leaf::Strings;
    }
    if rules.options.is_some() {
        return Leaf::Walked;
    }
    let whole = (rules.limits.iter()).all(|(limit, _)| limit.as_i64().is_some());
    if rules.has & !(HAS_KIND | HAS_NUMBER) == 0
        && rules.multiple.is_none()
        && allows(INTEGER)
        && whole
    {
        return Leaf::Range;
    }
    let text_alone = rules.has & !(HAS_KIND | HAS_STRING) == 0;
    match text_alone && allows(STRING) {
        true => Leaf::Text,
        false => Leaf::Walked,
    }
}

/// The lane the quick walk takes through `rules`.
/// An object's keywords with a combination beside them.
const BOTH: u8 = HAS_OBJECT | HAS_COMBINED;

pub(super) fn lane(rules: &Rules) -> Lane {
    let unevaluated = rules.unevaluated_fields.is_some() || rules.unevaluated_items.is_some();
    // A `$ref` beside the keywords is not theirs: it is followed first, by a way of its own
    // (`lanes::referred`), and the lane is the keywords'.
    let bare = rules.options.is_none() && rules.constant.is_none() && !unevaluated;
    let own = rules.has & !HAS_KIND;
    let object = (rules.object.as_ref()).is_some_and(|objects| objects.simple);
    let patterned = (rules.object.as_ref()).is_some_and(|objects| {
        !objects.patterns.is_empty() && objects.names.is_none() && !objects.closing
    });
    // Held to nothing after its fields but how many they are: `simple`, or that beside.
    let counted = (rules.object.as_ref()).is_some_and(|objects| {
        objects.ordered && objects.dependent.is_empty() && objects.dependent_schemas.is_empty()
    });
    // Names no property, and holds every field to one schema.
    let map = (rules.object.as_ref()).is_some_and(|objects| {
        objects.properties.is_empty() && matches!(objects.extra, Extra::Checked(_))
    });
    // Held to the names it requires and to nothing of its fields.
    let named = (rules.object.as_ref()).is_some_and(|objects| {
        objects.properties.is_empty() && matches!(objects.extra, Extra::Absent | Extra::Allowed)
    });
    let array = (rules.array.as_ref()).is_some_and(|arrays| {
        arrays.prefix.is_empty() && !arrays.unique && arrays.contains.is_none()
    });
    // One of the two unions and no other combination: alone, or beside an object's keywords.
    let one_union = rules.all_of.is_empty()
        && rules.not.is_none()
        && rules.condition.is_none()
        && rules.any_of.is_empty() != rules.one_of.is_empty();
    let union = one_union && rules.has & !(HAS_KIND | BOTH) == 0;
    // One combination alone, with not even a `type` beside it.
    let alone = rules.has == HAS_COMBINED && rules.condition.is_none();
    let unions = rules.any_of.is_empty() && rules.one_of.is_empty();
    let (all, not) = (!rules.all_of.is_empty(), rules.not.is_some());
    match (bare, own) {
        (true, HAS_OBJECT) if counted && named => Lane::Required,
        (true, HAS_OBJECT) if counted && map => Lane::Map,
        (true, HAS_OBJECT) if object => Lane::Object,
        (true, HAS_OBJECT) if patterned => Lane::Patterned,
        (true, HAS_OBJECT) => Lane::Fields,
        (true, HAS_ARRAY) if array => Lane::Array,
        (true, HAS_ARRAY) => Lane::Items,
        (true, HAS_COMBINED) if union && rules.has == HAS_COMBINED => Lane::Union,
        (true, HAS_COMBINED) if alone && unions && not && !all => Lane::Not,
        (true, HAS_COMBINED) if alone && unions && all && !not => Lane::All,
        (true, HAS_NUMBER) => Lane::Number,
        (true, HAS_STRING) => Lane::Text,
        (true, HAS_COMBINED | BOTH) if union && (object || rules.object.is_none()) => Lane::Both,
        (false, 0) if !unevaluated => Lane::Kind,
        (true | false, _) => Lane::Walk,
    }
}

#[cfg(test)]
#[path = "leaves_tests.rs"]
mod tests;
//! A schema object's keywords, read in one pass over its fields: each kept where the draft knows
//! it (the arms' guards say which draft knows which keyword, and which names a resource), so the
//! compiler asks a field of `Keywords` for a keyword, not the map, and compares no keyword's name
//! twice. A keyword a draft does not know is a word of the schema's own, and asks nothing.

use serde_json::{Map, Value};

use crate::draft::Draft;

/// What one schema object says, keyword by keyword: `None` where it says nothing, or the draft
/// does not know the word.
#[derive(Default)]
pub(super) struct Keywords<'j> {
    /// How many keywords the object says, of those below.
    said: u8,
    pub(super) reference: Option<&'j Value>,
    /// `$id`, or `id` in draft 4.
    pub(super) id: Option<&'j Value>,
    /// `$dynamicRef` (2020-12) or `$recursiveRef` (2019-09).
    pub(super) dynamic: Option<&'j Value>,
    pub(super) kind: Option<&'j Value>,
    pub(super) options: Option<&'j Value>,
    pub(super) constant: Option<&'j Value>,
    pub(super) format: Option<&'j Value>,
    pub(super) pattern: Option<&'j Value>,
    pub(super) all_of: Option<&'j Value>,
    pub(super) any_of: Option<&'j Value>,
    pub(super) one_of: Option<&'j Value>,
    pub(super) not: Option<&'j Value>,
    pub(super) when: Option<&'j Value>,
    pub(super) then: Option<&'j Value>,
    pub(super) otherwise: Option<&'j Value>,
    pub(super) multiple_of: Option<&'j Value>,
    pub(super) minimum: Option<&'j Value>,
    pub(super) exclusive_minimum: Option<&'j Value>,
    pub(super) maximum: Option<&'j Value>,
    pub(super) exclusive_maximum: Option<&'j Value>,
    pub(super) min_length: Option<&'j Value>,
    pub(super) max_length: Option<&'j Value>,
    pub(super) unevaluated_properties: Option<&'j Value>,
    pub(super) unevaluated_items: Option<&'j Value>,
    pub(super) items: Option<&'j Value>,
    pub(super) prefix_items: Option<&'j Value>,
    /// Kept in every draft: 2020-12 reads it too beside a list of `items`, as an LLM's schema
    /// often writes it (`compile/containers.rs`).
    pub(super) additional_items: Option<&'j Value>,
    pub(super) min_items: Option<&'j Value>,
    pub(super) max_items: Option<&'j Value>,
    pub(super) unique_items: Option<&'j Value>,
    pub(super) contains: Option<&'j Value>,
    pub(super) min_contains: Option<&'j Value>,
    pub(super) max_contains: Option<&'j Value>,
    pub(super) required: Option<&'j Value>,
    pub(super) properties: Option<&'j Value>,
    pub(super) pattern_properties: Option<&'j Value>,
    pub(super) additional_properties: Option<&'j Value>,
    pub(super) property_names: Option<&'j Value>,
    pub(super) min_properties: Option<&'j Value>,
    pub(super) max_properties: Option<&'j Value>,
    pub(super) dependent_required: Option<&'j Value>,
    pub(super) dependent_schemas: Option<&'j Value>,
    pub(super) dependencies: Option<&'j Value>,
}

impl<'j> Keywords<'j> {
    /// The keywords of `rules`, as `draft` reads them.
    pub(super) fn of(rules: &'j Map<String, Value>, draft: Draft) -> Self {
        use Draft::{Four, Nineteen, Seven, Six, Twenty};
        let mut k = Keywords::default();
        for (key, value) in rules {
            let slot = match key.as_str() {
                "$ref" => &mut k.reference,
                "$id" if draft != Four => &mut k.id,
                "id" if draft == Four => &mut k.id,
                "$dynamicRef" if draft == Twenty => &mut k.dynamic,
                "$recursiveRef" if draft == Nineteen => &mut k.dynamic,
                "type" => &mut k.kind,
                "enum" => &mut k.options,
                "const" if draft >= Six => &mut k.constant,
                "format" => &mut k.format,
                "pattern" => &mut k.pattern,
                "allOf" => &mut k.all_of,
                "anyOf" => &mut k.any_of,
                "oneOf" => &mut k.one_of,
                "not" => &mut k.not,
                "if" if draft >= Seven => &mut k.when,
                "then" if draft >= Seven => &mut k.then,
                "else" if draft >= Seven => &mut k.otherwise,
                "multipleOf" => &mut k.multiple_of,
                "minimum" => &mut k.minimum,
                "exclusiveMinimum" => &mut k.exclusive_minimum,
                "maximum" => &mut k.maximum,
                "exclusiveMaximum" => &mut k.exclusive_maximum,
                "minLength" => &mut k.min_length,
                "maxLength" => &mut k.max_length,
                "unevaluatedProperties" if draft >= Nineteen => &mut k.unevaluated_properties,
                "unevaluatedItems" if draft >= Nineteen => &mut k.unevaluated_items,
                "items" => &mut k.items,
                "prefixItems" if draft == Twenty => &mut k.prefix_items,
                "additionalItems" => &mut k.additional_items,
                "minItems" => &mut k.min_items,
                "maxItems" => &mut k.max_items,
                "uniqueItems" => &mut k.unique_items,
                "contains" if draft >= Six => &mut k.contains,
                "minContains" if draft >= Nineteen => &mut k.min_contains,
                "maxContains" if draft >= Nineteen => &mut k.max_contains,
                "required" => &mut k.required,
                "properties" => &mut k.properties,
                "patternProperties" => &mut k.pattern_properties,
                "additionalProperties" => &mut k.additional_properties,
                "propertyNames" if draft >= Six => &mut k.property_names,
                "minProperties" => &mut k.min_properties,
                "maxProperties" => &mut k.max_properties,
                "dependentRequired" if draft >= Nineteen => &mut k.dependent_required,
                "dependentSchemas" if draft >= Nineteen => &mut k.dependent_schemas,
                "dependencies" if draft <= Seven => &mut k.dependencies,
                _ => continue,
            };
            *slot = Some(value);
            k.said = k.said.saturating_add(1);
        }
        k
    }

    /// Whether the object says no keyword at all: `{}`, or annotations alone. It allows anything.
    pub(super) fn silent(&self) -> bool {
        self.said == 0
    }

    /// `type`, where it is the one keyword the object says.
    pub(super) fn only_type(&self) -> Option<&'j Value> {
        self.kind.filter(|_| self.said == 1)
    }

    /// Whether any keyword of arrays is said (`additionalItems` only where the draft knows it).
    pub(super) fn of_arrays(&self, draft: Draft) -> bool {
        self.items.is_some()
            || self.prefix_items.is_some()
            || (self.additional_items.is_some() && draft <= Draft::Nineteen)
            || self.min_items.is_some()
            || self.max_items.is_some()
            || self.unique_items.is_some()
            || self.contains.is_some()
            || self.min_contains.is_some()
            || self.max_contains.is_some()
    }

    /// Whether any keyword of objects is said.
    pub(super) fn of_objects(&self) -> bool {
        self.required.is_some()
            || self.properties.is_some()
            || self.pattern_properties.is_some()
            || self.additional_properties.is_some()
            || self.property_names.is_some()
            || self.min_properties.is_some()
            || self.max_properties.is_some()
            || self.dependent_required.is_some()
            || self.dependent_schemas.is_some()
            || self.dependencies.is_some()
            || self.unevaluated_properties.is_some()
    }
}

#[cfg(test)]
#[path = "read_tests.rs"]
mod tests;
//! Tagged unions: a `oneOf` or `anyOf` whose branches each require a field of one name and hold
//! it to a few strings of their own (`"type": {"const": "cargo"}`), as the schemas of tool calls
//! and of an LLM's structured answers are written. In an object, that field's value names the
//! only branches that can match: a branch that requires it and does not allow the value fails
//! whatever else it asks, as its keywords all must hold. The walk then tries those alone.

use crate::text::{field, order, same_text};
use serde_json::Value;

use super::each;
use crate::node::{Id, Node, Rules};

/// A value of the tag with the places of the branches that allow it.
type Leaves = (Box<str>, Box<[u32]>);

/// A union's tag: the field, and which branches each of its values leaves to try.
pub(crate) struct Tag {
    name: Box<str>,
    /// Each value, in order, with the places of the branches that allow it.
    by_value: Box<[Leaves]>,
    /// The branches the field does not settle: tried whatever it holds.
    untagged: Box<[u32]>,
}

/// How deep a branch's `$ref`s and `allOf`s are followed to find its tag.
const DEPTH: usize = 8;

impl Tag {
    /// The branches of the union `value` can match, in two lists; `None` where the tag says
    /// nothing (the value is not an object), and every branch is tried.
    pub(crate) fn picks(&self, value: &Value) -> Option<(&[u32], &[u32])> {
        let fields = value.as_object()?;
        let tagged: &[u32] = match field(fields, &self.name) {
            Some(Value::String(text)) => {
                let found = match self.by_value.len() {
                    // A few values are walked to, each told apart by its length first.
                    0..=8 => (self.by_value.iter()).find(|(option, _)| same_text(option, text)),
                    _ => (self.by_value)
                        .binary_search_by(|(option, _)| order(option.as_bytes(), text.as_bytes()))
                        .ok()
                        .and_then(|at| self.by_value.get(at)),
                };
                found.map_or(&[], |(_, branches)| branches)
            }
            // Each tagged branch requires the field and allows only strings.
            _ => &[],
        };
        Some((tagged, &self.untagged))
    }
}

/// Every union of `nodes` given its tag, where its branches have one.
pub(crate) fn mark(nodes: &mut [Node]) {
    let tags = |nodes: &[Node], rules: &Rules| {
        let (any, one) = (tag(nodes, &rules.any_of), tag(nodes, &rules.one_of));
        (any.is_some() || one.is_some()).then_some((any, one))
    };
    each(nodes, tags, |rules, (any, one)| {
        (rules.any_tag, rules.one_tag) = (any.map(Box::new), one.map(Box::new));
    });
}

/// The tag of a union of `branches`, where one field settles all but at most one of them.
fn tag(nodes: &[Node], branches: &[Id]) -> Option<Tag> {
    let first = *branches.first()?;
    if branches.len() < 3 {
        return None;
    }
    let mut names = vec![];
    fields(nodes, first, DEPTH, &mut names);
    names.sort_unstable();
    names.dedup();
    names
        .into_iter()
        .filter_map(|name| tagged_by(nodes, branches, name))
        .min_by_key(|tag| tag.untagged.len())
        .filter(|tag| tag.untagged.len() + 1 < branches.len())
}

/// The union's tag by the field `name`.
fn tagged_by(nodes: &[Node], branches: &[Id], name: &str) -> Option<Tag> {
    let mut by_value: Vec<(Box<str>, Vec<u32>)> = vec![];
    let mut untagged = vec![];
    for (place, &branch) in branches.iter().enumerate() {
        let place = u32::try_from(place).ok()?;
        let values = required(nodes, branch, name, DEPTH)
            .then(|| strings(nodes, branch, name, DEPTH))
            .flatten();
        let Some(values) = values else {
            untagged.push(place);
            continue;
        };
        for value in values {
            match by_value.iter_mut().find(|(known, _)| **known == *value) {
                Some((_, places)) => places.push(place),
                None => by_value.push((value.into(), vec![place])),
            }
        }
    }
    by_value.sort_unstable_by(|a, b| a.0.cmp(&b.0));
    Some(Tag {
        name: name.into(),
        by_value: (by_value.into_iter())
            .map(|(value, places)| (value, places.into()))
            .collect(),
        untagged: untagged.into(),
    })
}

/// The rules a branch holds a value to: its own, those of its `$ref` and of its `allOf`.
fn chain<'n>(
    nodes: &'n [Node],
    id: Id,
    depth: usize,
    each: &mut dyn FnMut(&'n Rules) -> bool,
) -> bool {
    let Some(Node::Rules(rules)) = nodes.get(id) else {
        return false;
    };
    if each(rules) {
        return true;
    }
    let Some(depth) = depth.checked_sub(1) else {
        return false;
    };
    let mut next = rules
        .reference
        .into_iter()
        .chain(rules.all_of.iter().copied());
    next.any(|id| chain(nodes, id, depth, each))
}

/// The names of the fields the branch both requires and names in `properties`.
fn fields<'n>(nodes: &'n [Node], id: Id, depth: usize, out: &mut Vec<&'n str>) {
    let Some(Node::Rules(rules)) = nodes.get(id) else {
        return;
    };
    if let Some(objects) = &rules.object {
        out.extend(
            objects
                .required
                .iter()
                .map(|field| objects.required_name(field)),
        );
    }
    if let Some(depth) = depth.checked_sub(1) {
        for next in rules
            .reference
            .into_iter()
            .chain(rules.all_of.iter().copied())
        {
            fields(nodes, next, depth, out);
        }
    }
}

/// Whether the branch requires the field `name`.
fn required(nodes: &[Node], id: Id, name: &str, depth: usize) -> bool {
    chain(nodes, id, depth, &mut |rules| {
        (rules.object.as_ref()).is_some_and(|objects| {
            (objects.required.iter()).any(|field| objects.required_name(field) == name)
        })
    })
}

/// The strings the branch holds the field `name` to, where its schema there lists only strings.
fn strings<'n>(nodes: &'n [Node], id: Id, name: &str, depth: usize) -> Option<Vec<&'n str>> {
    let mut found = None;
    chain(nodes, id, depth, &mut |rules| {
        let field = (rules.object.as_ref())
            .and_then(|objects| (objects.properties.iter()).find(|p| *p.name == *name));
        if let Some(field) = field {
            found = allowed(nodes, field.id, depth);
        }
        found.is_some()
    });
    found
}

/// The strings a schema allows, where it allows only a list of them (`const` or `enum`).
fn allowed(nodes: &[Node], id: Id, depth: usize) -> Option<Vec<&str>> {
    let mut found = None;
    chain(nodes, id, depth, &mut |rules| {
        found = match (&rules.constant, &rules.options) {
            (Some(Value::String(one)), _) => Some(vec![one.as_str()]),
            (_, Some(Value::Array(options))) => options.iter().map(Value::as_str).collect(),
            _ => None,
        };
        found.is_some()
    });
    found
}

#[cfg(test)]
#[path = "tags_tests.rs"]
mod tests;
//! A union of names: an `anyOf` or a `oneOf` whose every branch is an `enum` of strings, a
//! `const` that is a string, or such a union again (a list of scopes, an `enum` whose values
//! each carry a title) holds the strings of one list and nothing else. The list is found once
//! here, each string a branch names tried against the union as it is walked, and a quick walk
//! asks the list (`Walk::holds`). A walk that says what is wrong still goes through the
//! branches, and says the same.

use serde_json::Value;

use crate::hash::{Listed, Table};
use crate::node::{ALL, INTEGER, Id, Lane, Leaf, NUMBER, Node, OBJECT, TYPES_ALONE, kind_of};
use crate::validate::Walk;

/// The most strings a union's branches may name between them for its list to be made.
const MOST: usize = 512;
/// How deep a union's branches are followed.
const DEPTH: usize = 8;

#[cold]
pub(super) fn settle(nodes: &mut [Node]) {
    for id in 0..nodes.len() {
        let Some(Node::Rules(rules)) = nodes.get(id) else {
            continue;
        };
        if !matches!(rules.lane, Lane::Union | Lane::Both) {
            continue;
        }
        let branches = rules.any_of.iter().chain(&*rules.one_of);
        let kinds: Box<[u8]> = branches.map(|branch| kinds(nodes, *branch)).collect();
        if let Some(Node::Rules(rules)) = nodes.get_mut(id) {
            rules.kinds = kinds;
        }
    }
    let mut lists = vec![];
    for (id, node) in nodes.iter().enumerate() {
        let union = matches!(node, Node::Rules(rules) if rules.lane == Lane::Union);
        let mut names = vec![];
        if !union || !named(nodes, id, 0, &mut names) || names.len() > MOST {
            continue;
        }
        names.sort_unstable();
        names.dedup();
        // Strings alone are tried: neither the draft's integers nor a map's order is read.
        let (patterns, strict, sorted) = (&[][..], false, true);
        let walk = Walk {
            nodes,
            patterns,
            strict,
            sorted,
        };
        let held = (names
            .into_iter()
            .map(|name| Value::String(name.to_string())))
        .filter(|name| walk.holds(id, name, 0))
        .collect::<Vec<Value>>();
        lists.push((id, held));
    }
    for (id, options) in lists {
        if let Some(Node::Rules(rules)) = nodes.get_mut(id) {
            let table = Table::of(&options);
            rules.listed = Some(Box::new(Listed { options, table }));
        }
    }
    for id in 0..nodes.len() {
        if let Some(branches) = required(nodes, id)
            && let Some(Node::Rules(rules)) = nodes.get_mut(id)
            && let Some(objects) = &mut rules.object
        {
            for (property, bit) in objects.properties.iter_mut().zip(&branches.bits) {
                property.bit = *bit;
            }
            (objects.branches, objects.named) = (branches.masks, branches.places);
        }
    }
}

/// The kinds of value branch `id` can hold at all, read off its types, its `enum` and its
/// `const`; every kind where it says none of them. A number of either sort stands for both.
fn kinds(nodes: &[Node], id: Id) -> u8 {
    let wide = |kinds: u8| match kinds & (NUMBER | INTEGER) {
        0 => kinds,
        _ => kinds | NUMBER | INTEGER,
    };
    let mut id = id;
    for _ in 0..DEPTH {
        let rules = match nodes.get(id) {
            Some(Node::Rules(rules)) => rules,
            Some(Node::Types(types, _)) => return wide(*types) | TYPES_ALONE,
            Some(Node::Never) => return 0,
            Some(Node::Any) | None => return ALL,
        };
        match (rules.only_types, rules.alias) {
            (Some(types), _) => return wide(types) | TYPES_ALONE,
            (None, Some(target)) => id = target,
            (None, None) => {
                let listed = matches!(rules.options, Some(Value::Array(_)));
                let options = if listed {
                    wide(rules.option_kinds)
                } else {
                    ALL
                };
                let constant =
                    (rules.constant.as_ref()).map_or(ALL, |one| wide(kind_of(one, false)));
                return rules.types.map_or(ALL, wide) & options & constant;
            }
        }
    }
    ALL
}

/// What `required` finds: every property's bit, each branch's names as those bits, and the
/// places of the properties a branch names.
struct Branches {
    bits: Vec<u64>,
    masks: Box<[u64]>,
    places: Box<[usize]>,
}

/// For an object with one union beside it whose every branch only requires names the object's
/// `properties` hold: each property's bit (its own where `required` gave it one, a free one
/// where a branch names it) and each branch's names as those bits. `None` for any other node,
/// or where the bits run out.
fn required(nodes: &[Node], id: Id) -> Option<Branches> {
    let Some(Node::Rules(rules)) = nodes.get(id) else {
        return None;
    };
    let objects = rules.object.as_ref().filter(|_| rules.lane == Lane::Both)?;
    let mut bits: Vec<u64> = objects.properties.iter().map(|p| p.bit).collect();
    let mut used = bits.iter().fold(0, |all, bit| all | bit);
    let (mut branches, mut places) = (vec![], vec![]);
    for branch in rules.any_of.iter().chain(&*rules.one_of) {
        let Some(Node::Rules(branch)) = nodes.get(*branch) else {
            return None;
        };
        let names = branch.object.as_ref().filter(|names| {
            branch.lane == Lane::Required
                && branch.reference.is_none()
                && !names.closing
                && branch.leaf == Leaf::Walked
                && branch.types.is_none_or(|types| types & OBJECT != 0)
        })?;
        let mut mask = 0;
        for name in names.required.iter().map(|it| names.required_name(it)) {
            let place = (objects.properties)
                .binary_search_by(|property| (*property.name).cmp(name))
                .ok()?;
            if !places.contains(&place) {
                places.push(place);
            }
            let bit = bits.get_mut(place)?;
            if *bit == 0 {
                // The lowest bit no property has yet; none left is no list of branches.
                *bit = 1_u64.checked_shl(used.trailing_ones())?;
                used |= *bit;
            }
            mask |= *bit;
        }
        branches.push(mask);
    }
    let (masks, places) = (branches.into_boxed_slice(), places.into_boxed_slice());
    Some(Branches {
        bits,
        masks,
        places,
    })
}

/// Whether node `id` holds strings it names and nothing else, each of them added to `names`.
fn named<'n>(nodes: &'n [Node], id: Id, depth: usize, names: &mut Vec<&'n str>) -> bool {
    let Some(Node::Rules(rules)) = nodes.get(id).filter(|_| depth < DEPTH) else {
        return false;
    };
    if let Some(target) = rules.alias {
        return named(nodes, target, depth + 1, names);
    }
    match (rules.leaf, rules.lane, &rules.options, &rules.constant) {
        (Leaf::Strings, _, Some(Value::Array(options)), _) => {
            names.extend(options.iter().filter_map(Value::as_str));
            true
        }
        (Leaf::Const, _, _, Some(Value::String(only))) => {
            names.push(only);
            true
        }
        (Leaf::Walked, Lane::Union, _, _) => (rules.any_of.iter().chain(&*rules.one_of))
            .all(|branch| named(nodes, *branch, depth + 1, names)),
        (Leaf::Walked | Leaf::Strings | Leaf::Const | Leaf::Range | Leaf::Text, _, _, _) => false,
    }
}

#[cfg(test)]
#[path = "unions_tests.rs"]
mod tests;
//! A JSON text the output limit cut off, or one still being written: what of it was written
//! whole, and where it was still writing. A model's answer or a call's arguments stop midway
//! when the limit is reached; the fields written before the cut are still there, and are what a
//! program can act on or check.

use serde_json::Value;

/// Parses tried when the text stops inside a string: as it came, then with its last escape left
/// out, twice at most (half a pair of surrogates is two escapes).
const TRIES: usize = 3;

/// A step from a value into the one inside it that was still being written.
#[derive(Debug, PartialEq, Eq)]
pub(crate) enum Step {
    Key(String),
    Index(usize),
}

/// What a text wrote whole, and where it was still writing.
pub(crate) struct Cut {
    pub(crate) value: Value,
    /// From the root down to the innermost value still open: an object, an array, or the string
    /// `text` says. None where a name on the way could not be read.
    pub(crate) path: Option<Vec<Step>>,
    /// Whether the innermost open value is a string cut midway.
    pub(crate) text: bool,
    /// Whether nothing was open: the text is one whole value.
    pub(crate) whole: bool,
}

/// The value `text` holds, where it is whole, or what of it was written whole where it stops
/// midway: the string it stops in closed (a field's value, not its name), every object and
/// array still open closed, and what the cut left unfinished left out (a name with no value, a
/// number or a word that may go on, half an escape). `None` for a text that is not the start of
/// a JSON value.
pub fn whole(text: &str) -> Option<Value> {
    cut(text).map(|cut| cut.value)
}

/// `text` read as `whole` reads it, with where it was still writing.
pub(crate) fn cut(text: &str) -> Option<Cut> {
    if let Ok(value) = serde_json::from_str(text) {
        let (path, text, whole) = (Some(vec![]), false, true);
        return Some(Cut {
            value,
            path,
            text,
            whole,
        });
    }
    let scanned = scan(text);
    let closed = |text: &str, frames: &[Frame]| -> Option<Value> {
        serde_json::from_str(&format!("{text}{}", closers(frames))).ok()
    };
    if scanned.in_string {
        // A value's string is kept as far as it came; a name's has no value, and is left out.
        let mut kept = text;
        for _ in 0..TRIES {
            if let Some(value) = closed(&format!("{kept}\""), &scanned.frames) {
                let path = path(&scanned.frames, true);
                return Some(Cut {
                    value,
                    path,
                    text: true,
                    whole: false,
                });
            }
            match kept.rfind('\\') {
                Some(escape) => kept = kept.get(..escape)?,
                None => break,
            }
        }
    } else if !unfinished(text)
        && let Some(value) = closed(text, &scanned.frames)
    {
        // It stops where a value ends.
        let path = path(&scanned.frames, false);
        return Some(Cut {
            value,
            path,
            text: false,
            whole: false,
        });
    }
    // The last place the text can be cut at: after an opening bracket, or before a comma.
    let kept = text.get(..scanned.safe?)?;
    let frames = scan(kept).frames;
    let value = closed(kept, &frames)?;
    let path = path(&frames, false);
    Some(Cut {
        value,
        path,
        text: false,
        whole: false,
    })
}

/// An object or an array still open where the text stops, and where in it the text stands.
enum Frame {
    /// The name last read (none where it could not be), and whether a name is being read.
    Object {
        key: Option<String>,
        naming: bool,
    },
    Array {
        index: usize,
    },
}

/// What is open where a text stops.
struct Scan {
    /// Outermost first.
    frames: Vec<Frame>,
    in_string: bool,
    /// The last place the text can be cut at.
    safe: Option<usize>,
}

fn scan(text: &str) -> Scan {
    let mut frames = Vec::new();
    let mut safe = None;
    let (mut in_string, mut escaped, mut started) = (false, false, 0);
    for (at, c) in text.char_indices() {
        match (in_string, escaped, c) {
            (true, true, _) => escaped = false,
            (true, false, '\\') => escaped = true,
            (true, false, '"') => {
                in_string = false;
                if let Some(Frame::Object { key, naming: true }) = frames.last_mut() {
                    let raw = text.get(started..=at);
                    *key = raw.and_then(|raw| serde_json::from_str(raw).ok());
                }
            }
            (true, false, _) => {}
            (false, _, '"') => (in_string, started) = (true, at),
            (false, _, '{') => {
                frames.push(Frame::Object {
                    key: None,
                    naming: true,
                });
                safe = Some(at + 1);
            }
            (false, _, '[') => {
                frames.push(Frame::Array { index: 0 });
                safe = Some(at + 1);
            }
            (false, _, '}' | ']') => {
                frames.pop();
            }
            (false, _, ':') => {
                if let Some(Frame::Object { naming, .. }) = frames.last_mut() {
                    *naming = false;
                }
            }
            (false, _, ',') => {
                safe = Some(at);
                match frames.last_mut() {
                    Some(Frame::Object { key, naming }) => (*key, *naming) = (None, true),
                    Some(Frame::Array { index }) => *index += 1,
                    None => {}
                }
            }
            (false, _, _) => {}
        }
    }
    Scan {
        frames,
        in_string,
        safe,
    }
}

/// What closes every frame, innermost first.
fn closers(frames: &[Frame]) -> String {
    let closer = |frame: &Frame| match frame {
        Frame::Object { .. } => '}',
        Frame::Array { .. } => ']',
    };
    frames.iter().rev().map(closer).collect()
}

/// The steps from the root to the innermost open container, and one more into the value it
/// stands in where that is an open string (`into`). None where a name on the way was not read.
fn path(frames: &[Frame], into: bool) -> Option<Vec<Step>> {
    let steps = match into {
        true => frames.len(),
        false => frames.len().saturating_sub(1),
    };
    let step = |frame: &Frame| match frame {
        Frame::Object { key, .. } => key.clone().map(Step::Key),
        Frame::Array { index } => Some(Step::Index(*index)),
    };
    frames.iter().take(steps).map(step).collect()
}

/// Whether `text` stops in a number, which may go on: a digit, a sign, a point, or an exponent's
/// letter after a digit.
fn unfinished(text: &str) -> bool {
    let mut last = text.trim_end().chars().rev();
    match (last.next(), last.next()) {
        (Some('0'..='9' | '.' | '-' | '+'), _) => true,
        (Some('e' | 'E'), Some('0'..='9' | '.')) => true,
        (Some(_) | None, Some(_) | None) => false,
    }
}

#[cfg(test)]
#[path = "cut_tests.rs"]
mod tests;
//! Which JSON Schema a document is written to (its `$schema`; 2020-12 when it names none), and
//! what that changes: whether a `$ref` hides the keywords beside it (up to draft 7), whether `1.0`
//! is an integer (not in draft 4), and how the bounds are written. The keywords each draft knows,
//! and the one that names a resource (`id` before draft 6), are read in `compile/read.rs`; one
//! it does not know is a word of the schema's own, and asks nothing.

use serde_json::Value;

/// The drafts, in the order they came.
#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub(crate) enum Draft {
    Four,
    Six,
    Seven,
    Nineteen,
    Twenty,
}

impl Draft {
    /// The draft `root`'s `$schema` names; 2020-12 for none, or one it does not know.
    pub(crate) fn of(root: &Value) -> Self {
        let named = root.get("$schema").and_then(Value::as_str).unwrap_or("");
        [
            ("draft-03", Draft::Four),
            ("draft-04", Draft::Four),
            ("draft-06", Draft::Six),
            ("draft-07", Draft::Seven),
            ("2019-09", Draft::Nineteen),
        ]
        .into_iter()
        .find(|(name, _)| named.contains(name))
        .map_or(Draft::Twenty, |(_, draft)| draft)
    }

    /// Whether a `$ref` hides every keyword beside it.
    pub(crate) fn ref_alone(self) -> bool {
        self <= Draft::Seven
    }

    /// Whether only a number written without a fraction is an integer (`1.0` is not).
    pub(crate) fn strict_integers(self) -> bool {
        self == Draft::Four
    }

    /// Whether `exclusiveMinimum` and `exclusiveMaximum` are flags on `minimum` and `maximum`.
    pub(crate) fn flag_bounds(self) -> bool {
        self == Draft::Four
    }
}

#[cfg(test)]
#[path = "draft_tests.rs"]
mod tests;
//! A schema fitted to a provider's strict mode. Each provider holds a model to its own part of
//! JSON Schema and refuses or ignores the rest; `fit` gives the schema to send (what the
//! provider does not take, taken out; what it asks of every object, set) and says each change,
//! so the program knows what the provider will not hold. The answer is still checked against the
//! schema as it was written (`Schema`): that is where what was taken out is held.
//!
//! The rules are the providers' documentation as it read in November 2026, and move with it.

use serde_json::{Map, Value, json};

/// A provider whose strict mode holds a model to part of JSON Schema.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[non_exhaustive]
pub enum Provider {
    /// OpenAI's structured outputs and strict function calling.
    OpenAi,
    /// Anthropic's structured outputs and strict tool use.
    Anthropic,
    /// Gemini's structured output.
    Gemini,
}

/// A schema as a provider's strict mode takes it.
#[derive(Clone, Debug, PartialEq)]
pub struct Fitted {
    /// The schema to send.
    pub schema: Value,
    /// Every change made to fit it, each with where in the schema (`schema.properties.age`):
    /// what the provider will not hold, and what it asked to be set.
    pub changes: Vec<String>,
}

/// What a provider's strict mode takes.
struct Rules {
    provider: Provider,
    /// The keywords it refuses or ignores, beside those none takes (`COMMON`): taken out.
    dropped: &'static [&'static str],
    /// The formats it holds: any other is taken out.
    formats: &'static [&'static str],
}

impl Rules {
    /// Whether every object must refuse fields it does not name.
    fn closed(&self) -> bool {
        matches!(self.provider, Provider::OpenAi | Provider::Anthropic)
    }

    /// Whether every property must be required: one that was not may be null instead.
    fn all_required(&self) -> bool {
        self.provider == Provider::OpenAi
    }

    /// Whether `minItems` is held only up to one.
    fn small_min_items(&self) -> bool {
        self.provider == Provider::Anthropic
    }

    /// Whether `const` is sent as an `enum` of one value.
    fn const_as_enum(&self) -> bool {
        self.provider == Provider::Gemini
    }
}

/// Keywords none of the three holds.
const COMMON: [&str; 16] = [
    "not",
    "if",
    "then",
    "else",
    "dependentRequired",
    "dependentSchemas",
    "dependencies",
    "minLength",
    "maxLength",
    "uniqueItems",
    "contains",
    "minContains",
    "maxContains",
    "patternProperties",
    "propertyNames",
    "minProperties",
];

impl Provider {
    fn rules(self) -> Rules {
        match self {
            Provider::OpenAi => Rules {
                provider: self,
                dropped: &[
                    "allOf",
                    "maxProperties",
                    "unevaluatedProperties",
                    "unevaluatedItems",
                    "prefixItems",
                ],
                formats: &[
                    "date-time",
                    "time",
                    "date",
                    "duration",
                    "email",
                    "hostname",
                    "ipv4",
                    "ipv6",
                    "uuid",
                ],
            },
            Provider::Anthropic => Rules {
                provider: self,
                dropped: &[
                    "minimum",
                    "maximum",
                    "exclusiveMinimum",
                    "exclusiveMaximum",
                    "multipleOf",
                    "maxItems",
                    "maxProperties",
                    "unevaluatedProperties",
                    "unevaluatedItems",
                    "prefixItems",
                ],
                formats: &[
                    "date-time",
                    "time",
                    "date",
                    "duration",
                    "email",
                    "hostname",
                    "uri",
                    "ipv4",
                    "ipv6",
                    "uuid",
                ],
            },
            Provider::Gemini => Rules {
                provider: self,
                dropped: &[
                    "allOf",
                    "exclusiveMinimum",
                    "exclusiveMaximum",
                    "multipleOf",
                    "pattern",
                    "maxProperties",
                    "unevaluatedProperties",
                    "unevaluatedItems",
                ],
                formats: &["date-time", "date", "time"],
            },
        }
    }
}

/// `schema` as `provider`'s strict mode takes it, with every change made to fit it. A schema
/// that already fits comes back as it is, with no change.
pub fn fit(schema: &Value, provider: Provider) -> Fitted {
    let mut changes = vec![];
    let schema = fitted(schema, &provider.rules(), "schema", &mut changes);
    Fitted { schema, changes }
}

/// The schema at `at`, fitted.
fn fitted(schema: &Value, rules: &Rules, at: &str, changes: &mut Vec<String>) -> Value {
    let Value::Object(said) = schema else {
        return schema.clone();
    };
    let mut out = Map::new();
    for (key, value) in said {
        let kept = match key.as_str() {
            _ if rules.dropped.contains(&key.as_str()) || COMMON.contains(&key.as_str()) => None,
            "format"
                if !value
                    .as_str()
                    .is_some_and(|name| rules.formats.contains(&name)) =>
            {
                None
            }
            "minItems" if rules.small_min_items() && value.as_u64().is_some_and(|n| n > 1) => None,
            "properties" | "$defs" | "definitions" => Some(each(value, rules, at, key, changes)),
            "items" | "additionalProperties" => {
                Some(fitted(value, rules, &format!("{at}.{key}"), changes))
            }
            "anyOf" | "oneOf" | "allOf" | "prefixItems" => {
                Some(list(value, rules, at, key, changes))
            }
            _ => Some(value.clone()),
        };
        match (key.as_str(), kept) {
            (_, None) => changes.push(format!("{at}: `{key}` is not held: taken out")),
            ("oneOf", Some(branches)) if !said.contains_key("anyOf") => {
                changes.push(format!("{at}: `oneOf` sent as `anyOf`"));
                out.insert("anyOf".into(), branches);
            }
            ("oneOf", Some(_)) => {
                changes.push(format!(
                    "{at}: `oneOf` beside `anyOf` is not held: taken out"
                ));
            }
            ("const", Some(only)) if rules.const_as_enum() => {
                changes.push(format!("{at}: `const` sent as an `enum` of one value"));
                out.insert("enum".into(), json!([only]));
            }
            (_, Some(kept)) => {
                out.insert(key.clone(), kept);
            }
        }
    }
    if is_object(&out) {
        close(&mut out, rules, at, changes);
        require(&mut out, rules, at, changes);
    }
    Value::Object(out)
}

/// Each schema of a map of them (`properties`, `$defs`), fitted.
fn each(map: &Value, rules: &Rules, at: &str, key: &str, changes: &mut Vec<String>) -> Value {
    let Value::Object(named) = map else {
        return map.clone();
    };
    let fit = |(name, schema): (&String, &Value)| {
        let inner = fitted(schema, rules, &format!("{at}.{key}.{name}"), changes);
        (name.clone(), inner)
    };
    Value::Object(named.iter().map(fit).collect())
}

/// Each schema of a list of them (`anyOf`), fitted.
fn list(list: &Value, rules: &Rules, at: &str, key: &str, changes: &mut Vec<String>) -> Value {
    let Value::Array(schemas) = list else {
        return list.clone();
    };
    let fit = |(place, schema): (usize, &Value)| {
        fitted(schema, rules, &format!("{at}.{key}[{place}]"), changes)
    };
    Value::Array(schemas.iter().enumerate().map(fit).collect())
}

/// Whether the keywords are an object's: it says `properties`, or its `type` is or lists
/// `object`.
fn is_object(said: &Map<String, Value>) -> bool {
    let typed = match said.get("type") {
        Some(Value::String(name)) => name == "object",
        Some(Value::Array(names)) => names.iter().any(|name| name == "object"),
        Some(_) | None => false,
    };
    typed || said.contains_key("properties")
}

/// Where the provider asks every object to refuse fields it does not name: so set.
fn close(out: &mut Map<String, Value>, rules: &Rules, at: &str, changes: &mut Vec<String>) {
    if !rules.closed() || out.get("additionalProperties") == Some(&Value::Bool(false)) {
        return;
    }
    let was = match out.get("additionalProperties") {
        None | Some(Value::Bool(_)) => "set to false, as the provider asks",
        Some(_) => "was a schema, which is not held: set to false",
    };
    changes.push(format!("{at}: `additionalProperties` {was}"));
    out.insert("additionalProperties".into(), Value::Bool(false));
}

/// Where the provider asks every property to be required: one that was not is, and may be null.
fn require(out: &mut Map<String, Value>, rules: &Rules, at: &str, changes: &mut Vec<String>) {
    let names: Vec<String> = match (rules.all_required(), out.get("properties")) {
        (true, Some(Value::Object(properties))) => properties.keys().cloned().collect(),
        (true | false, Some(_) | None) => return,
    };
    let mut required: Vec<Value> = match out.get("required") {
        Some(Value::Array(listed)) => listed.clone(),
        Some(_) | None => vec![],
    };
    for name in names {
        if required.iter().any(|listed| *listed == name.as_str()) {
            continue;
        }
        changes.push(format!(
            "{at}.properties.{name}: made required and nullable, as the provider asks"
        ));
        if let Some(Value::Object(properties)) = out.get_mut("properties")
            && let Some(property) = properties.get_mut(&name)
        {
            *property = nullable(property.take());
        }
        required.push(Value::String(name));
    }
    out.insert("required".into(), Value::Array(required));
}

/// `schema`, or null: `null` added to its `type` where it says one, else an `anyOf` with it.
fn nullable(schema: Value) -> Value {
    let wrapped = |schema: Value| json!({"anyOf": [schema, {"type": "null"}]});
    let Value::Object(mut said) = schema else {
        return wrapped(schema);
    };
    match said.get("type").cloned() {
        Some(Value::String(name)) if name != "null" => {
            said.insert("type".into(), json!([name, "null"]));
        }
        Some(Value::String(_)) => {}
        Some(Value::Array(mut names)) => {
            if !names.iter().any(|name| name == "null") {
                names.push(json!("null"));
            }
            said.insert("type".into(), Value::Array(names));
        }
        Some(_) | None => return wrapped(Value::Object(said)),
    }
    // An `enum` beside the type must allow null too.
    if let Some(Value::Array(options)) = said.get_mut("enum")
        && !options.contains(&Value::Null)
    {
        options.push(Value::Null);
    }
    Value::Object(said)
}

#[cfg(test)]
#[path = "fit_tests.rs"]
mod tests;
//! The `format` keyword's checks (draft 2020-12), each strict to its RFC as the official
//! JSON-Schema-Test-Suite reads it: dates and times (`time.rs`), IP addresses (`ip.rs`),
//! hostnames and email addresses (`host.rs`, an A-label's Unicode in `idna.rs`), URIs and IRIs
//! (`uri.rs`), JSON pointers (`pointer.rs`), URI templates (`template.rs`) and UUIDs. Each
//! scans the bytes once, with no allocation and no regular expression: it runs on every answer a
//! model gives. The release is built for size (`opt-level = "z"`), which calls what it could
//! inline: the few helpers every byte goes through are inlined always, and the loops are plain.
//! `regex`, `idn-hostname` and `idn-email` are not judged here: they need a regular expression
//! engine or Unicode's tables.

mod host;
mod idna;
mod ip;
mod marks;
mod pointer;
mod template;
mod time;
mod uri;

use uri::Chars;

/// A format's check, found once by its name when the schema is compiled.
pub(crate) type Check = fn(&[u8]) -> bool;

/// How a hostname is read: as RFC 1123 alone (drafts 4 and 6), or with IDNA's rules for an
/// A-label (from draft 7).
#[derive(Clone, Copy)]
pub(crate) enum Hostnames {
    Rfc1123,
    Idna,
}

/// The check of the format `name`; `None` for a format not known here.
pub(crate) fn resolve(name: &str, hostnames: Hostnames) -> Option<Check> {
    Some(match name {
        "hostname" => match hostnames {
            Hostnames::Rfc1123 => host::rfc1123,
            Hostnames::Idna => host::hostname,
        },
        "date-time" => time::date_time,
        "date" => time::date,
        "time" => time::time,
        "duration" => time::duration,
        "email" => host::email,
        "ipv4" => ip::ipv4,
        "ipv6" => ip::ipv6,
        "uri" => |text| uri::absolute(text, Chars::Ascii),
        "uri-reference" => |text| uri::reference(text, Chars::Ascii),
        "iri" => |text| uri::absolute(text, Chars::Unicode),
        "iri-reference" => |text| uri::reference(text, Chars::Unicode),
        "uuid" => uuid,
        "json-pointer" => pointer::json_pointer,
        "relative-json-pointer" => pointer::relative,
        "regex" => |text| std::str::from_utf8(text).is_ok_and(crate::pattern::is_regex),
        "uri-template" => template::uri_template,
        _ => return None,
    })
}

/// The formats of JSON Schema not checked here: they need Unicode's tables. A schema that asks
/// one is told so; any other name is the schema's own annotation, which asks nothing.
pub(crate) fn unchecked(name: &str) -> bool {
    matches!(name, "idn-hostname" | "idn-email")
}

/// Whether `text` is valid as the format `name`; `None` for a format not known here.
#[cfg(test)]
pub(crate) fn check(name: &str, text: &str) -> Option<bool> {
    resolve(name, Hostnames::Idna).map(|check| check(text.as_bytes()))
}

/// 8-4-4-4-12 hex digits, in any case (RFC 9562).
fn uuid(text: &[u8]) -> bool {
    let Ok(t) = <&[u8; 36]>::try_from(text) else {
        return false;
    };
    // The 32 digits as four words of eight bytes, each checked at once.
    let words = [
        [t[0], t[1], t[2], t[3], t[4], t[5], t[6], t[7]],
        [t[9], t[10], t[11], t[12], t[14], t[15], t[16], t[17]],
        [t[19], t[20], t[21], t[22], t[24], t[25], t[26], t[27]],
        [t[28], t[29], t[30], t[31], t[32], t[33], t[34], t[35]],
    ];
    // Every check made, none skipped, and the four words judged together: no branch to
    // mispredict, and one test for them all.
    let [first, second, third, fourth] = words.map(u64::from_le_bytes);
    let ascii = (first | second | third | fourth) & TOPS == 0;
    let digits = hex_tops(first) & hex_tops(second) & hex_tops(third) & hex_tops(fourth);
    ([t[8], t[13], t[18], t[23]] == [b'-'; 4]) & ascii & (digits & TOPS == TOPS)
}

/// A byte of ones in each byte of a word, and each byte's top bit.
const ONES: u64 = 0x0101_0101_0101_0101;
const TOPS: u64 = ONES * 0x80;

/// The top bit of each byte of `word` that is an ASCII hex digit, where no byte is past 0x7F
/// (a sum then carries into no other byte): the bit says whether the byte is in a range.
#[inline(always)]
fn hex_tops(word: u64) -> u64 {
    let at_least = |x: u64, low: u64| x.wrapping_add((0x80 - low) * ONES);
    let lower = word | (ONES * 0x20);
    let digit = at_least(word, 0x30) & !at_least(word, 0x3A);
    let letter = at_least(lower, 0x61) & !at_least(lower, 0x67);
    digit | letter
}

/// The number two ASCII digits write.
#[inline(always)]
fn two_digits(tens: u8, ones: u8) -> Option<u8> {
    let (tens, ones) = (tens.wrapping_sub(b'0'), ones.wrapping_sub(b'0'));
    (tens < 10 && ones < 10).then(|| tens * 10 + ones)
}

/// Whether `text` starts with a percent-encoded byte: `%` and two hex digits.
#[inline(always)]
fn percent_encoded(text: &[u8]) -> bool {
    matches!(text, [b'%', high, low, ..] if high.is_ascii_hexdigit() && low.is_ascii_hexdigit())
}

/// The code point `text` starts with and its length in bytes, `text` being UTF-8.
fn code_point(text: &[u8]) -> Option<(u32, usize)> {
    let (&lead, rest) = text.split_first()?;
    let (length, bits) = match lead {
        0..=0x7F => return Some((u32::from(lead), 1)),
        0x80..=0xDF => (2, lead & 0x1F),
        0xE0..=0xEF => (3, lead & 0x0F),
        0xF0..=0xFF => (4, lead & 0x07),
    };
    let point = rest
        .get(..length - 1)?
        .iter()
        .fold(u32::from(bits), |point, &byte| {
            point << 6 | u32::from(byte & 0x3F)
        });
    Some((point, length))
}

/// RFC 3987's `ucschar`: what an IRI and a URI template's literal take beyond ASCII.
fn ucschar(c: u32) -> bool {
    matches!(c, 0xA0..=0xD7FF | 0xF900..=0xFDCF | 0xFDF0..=0xFFEF)
        || (0x1_0000..=0xE_FFFD).contains(&c)
            && c & 0xFFFF <= 0xFFFD
            && !(0xE_0000..0xE_1000).contains(&c)
}

/// RFC 3987's `iprivate`: the private use code points an IRI takes in its query.
fn iprivate(c: u32) -> bool {
    matches!(c, 0xE000..=0xF8FF | 0xF_0000..=0xF_FFFD | 0x10_0000..=0x10_FFFD)
}

#[cfg(test)]
#[path = "format_tests.rs"]
mod tests;
//! Hostnames (RFC 1123, with RFC 5891's A-labels) and email addresses (RFC 5321's `Mailbox`).

use super::idna;
use super::ip::{ipv4, ipv6};

/// Labels of ASCII letters, digits and hyphens joined by dots: each 1 to 63 long, starting and
/// ending with no hyphen, 253 in all, no dot at the end. A label with hyphens third and fourth is
/// an A-label (`xn--`), whose Punycode must decode to a valid U-label.
pub(super) fn hostname(text: &[u8]) -> bool {
    !text.is_empty() && text.len() <= 253 && text.split(|&c| c == b'.').all(label)
}

/// A hostname as RFC 1123 alone reads it, as drafts 4 and 6 do: no rule for an A-label.
pub(super) fn rfc1123(text: &[u8]) -> bool {
    !text.is_empty() && text.len() <= 253 && text.split(|&c| c == b'.').all(plain)
}

/// One label of RFC 1123: letters, digits and hyphens, 1 to 63, no hyphen at either end.
fn plain(text: &[u8]) -> bool {
    let (Some(&first), Some(&last)) = (text.first(), text.last()) else {
        return false;
    };
    text.len() <= 63
        && first != b'-'
        && last != b'-'
        && text.iter().all(|&c| c.is_ascii_alphanumeric() || c == b'-')
}

/// One label of a hostname.
fn label(text: &[u8]) -> bool {
    if !plain(text) {
        return false;
    }
    match text {
        [x, n, b'-', b'-', payload @ ..]
            if x.eq_ignore_ascii_case(&b'x') && n.eq_ignore_ascii_case(&b'n') =>
        {
            idna::a_label(payload)
        }
        [_, _, b'-', b'-', ..] => false,
        _ => true,
    }
}

/// `local@domain`: the local part dot-separated atoms or a quoted string, at most 64 long; the
/// domain a hostname, or an IPv4 or IPv6 address in brackets.
pub(super) fn email(text: &[u8]) -> bool {
    let Some(domain) = after_local(text) else {
        return false;
    };
    match domain {
        [b'[', literal @ .., b']'] => match literal.split_at_checked(5) {
            Some((tag, address)) if tag.eq_ignore_ascii_case(b"IPv6:") => ipv6(address),
            _ => ipv4(literal),
        },
        _ => hostname(domain),
    }
}

/// What follows the local part's `@`, `None` when there is no valid local part and `@`.
fn after_local(text: &[u8]) -> Option<&[u8]> {
    let end = match text.first() {
        Some(b'"') => quoted_end(text)?,
        _ => {
            let at = text.iter().position(|&c| c == b'@')?;
            let atoms = text.get(..at)?;
            let dot_string = atoms
                .split(|&c| c == b'.')
                .all(|atom| !atom.is_empty() && atom.iter().all(|&c| atext(c)));
            dot_string.then_some(at)?
        }
    };
    if end > 64 {
        return None;
    }
    text.get(end..)?.strip_prefix(b"@")
}

/// Where a quoted local part ends, after its closing quote: printable ASCII inside, a quote or a
/// backslash escaped by a backslash.
fn quoted_end(text: &[u8]) -> Option<usize> {
    let mut at = 1;
    loop {
        match *text.get(at)? {
            b'"' => return Some(at + 1),
            b'\\' => {
                let escaped = *text.get(at + 1)?;
                (b' '..=b'~').contains(&escaped).then_some(())?;
                at += 2;
            }
            b' '..=b'~' => at += 1,
            _ => return None,
        }
    }
}

/// RFC 5321's `atext`: what an atom of the local part is made of.
fn atext(c: u8) -> bool {
    c.is_ascii_alphanumeric() || b"!#$%&'*+-/=?^_`{|}~".contains(&c)
}
//! A hostname's A-label (`xn--`, RFC 5890): its Punycode (RFC 3492) decoded into a buffer on
//! the stack, then the U-label held to RFC 5891 and the contextual rules and exceptions of RFC
//! 5892 that need no table but the marks' (`marks.rs`). A code point's general category is not
//! looked up: the blocks that hold no letter, mark or digit are refused whole (`never_valid`),
//! but a symbol or punctuation elsewhere is taken, where a full IDNA check refuses it.

use super::marks::{is_mark, is_virama};

/// The most code points a label decodes to: a label is 63 bytes at most.
const MOST: usize = 63;

/// Whether `payload`, what follows `xn--`, is the Punycode of a valid U-label.
pub(super) fn a_label(payload: &[u8]) -> bool {
    let mut decoded = [0; MOST];
    decode(payload, &mut decoded)
        .and_then(|length| decoded.get(..length))
        .is_some_and(u_label)
}

/// RFC 3492, 6.2: `payload` decoded into `out`, and how many code points it holds.
fn decode(payload: &[u8], out: &mut [u32; MOST]) -> Option<usize> {
    let (basic, encoded) = match payload.iter().rposition(|&c| c == b'-') {
        Some(at) if at > 0 => (payload.get(..at)?, payload.get(at + 1..)?),
        _ => (&[][..], payload),
    };
    let mut length = 0;
    for &c in basic {
        *out.get_mut(length)? = u32::from(c);
        length += 1;
    }
    let (mut point, mut index, mut bias) = (128_u32, 0_u32, 72_u32);
    let mut digits = encoded.iter();
    while digits.len() > 0 {
        let before = index;
        let mut weight = 1_u32;
        let mut k = 36_u32;
        loop {
            let digit = digit(*digits.next()?)?;
            index = index.checked_add(digit.checked_mul(weight)?)?;
            let threshold = k.saturating_sub(bias).clamp(1, 26);
            if digit < threshold {
                break;
            }
            weight = weight.checked_mul(36 - threshold)?;
            k += 36;
        }
        let count = u32::try_from(length).ok()? + 1;
        bias = adapt(index - before, count, before == 0);
        point = point.checked_add(index / count)?;
        index %= count;
        // A basic code point is never encoded, and a surrogate is no character.
        if point < 0x80 || char::from_u32(point).is_none() {
            return None;
        }
        let at = usize::try_from(index).ok()?;
        let moved = out.get_mut(at..=length)?;
        moved.rotate_right(1);
        *moved.first_mut()? = point;
        length += 1;
        index += 1;
    }
    Some(length)
}

/// A Punycode digit's value.
fn digit(c: u8) -> Option<u32> {
    match c {
        b'a'..=b'z' => Some(u32::from(c - b'a')),
        b'A'..=b'Z' => Some(u32::from(c - b'A')),
        b'0'..=b'9' => Some(u32::from(c - b'0') + 26),
        _ => None,
    }
}

/// RFC 3492, 6.1: the bias after a code point is decoded.
fn adapt(delta: u32, count: u32, first: bool) -> u32 {
    let mut delta = if first { delta / 700 } else { delta / 2 };
    delta += delta / count;
    let mut k = 0;
    while delta > 35 * 26 / 2 {
        delta /= 35;
        k += 36;
    }
    k + 36 * delta / (delta + 38)
}

/// Whether a decoded label is a U-label: some code point beyond ASCII (its ASCII the hostname's
/// letters, digits and hyphens, in either case), no mark first, no hyphen first, last or third and
/// fourth, and RFC 5892's exceptions and contexts.
fn u_label(label: &[u32]) -> bool {
    let (Some(&first), Some(&last)) = (label.first(), label.last()) else {
        return false;
    };
    let hyphen = u32::from(b'-');
    if is_mark(first)
        || first == hyphen
        || last == hyphen
        || label.get(2..4) == Some(&[hyphen, hyphen][..])
        || label.iter().all(|&c| c < 0x80)
    {
        return false;
    }
    let mut kana_or_han = false;
    let mut katakana_dot = false;
    let mut arabic_digits = false;
    let mut extended_digits = false;
    for (at, &c) in label.iter().enumerate() {
        let before = at.checked_sub(1).and_then(|at| label.get(at)).copied();
        let after = label.get(at + 1).copied();
        let allowed = match c {
            // A.1: a ZERO WIDTH NON-JOINER, taken anywhere: its context is a virama or the
            // joining types of Arabic letters around it, which need a table.
            0x200C => true,
            // A.2: a ZERO WIDTH JOINER after a virama.
            0x200D => before.is_some_and(is_virama),
            // A.3: a MIDDLE DOT between two `l`s.
            0xB7 => before == Some(0x6C) && after == Some(0x6C),
            // A.4: a Greek KERAIA before Greek.
            0x375 => after.is_some_and(|c| matches!(c, 0x370..=0x3FF | 0x1F00..=0x1FFF)),
            // A.5, A.6: a Hebrew GERESH or GERSHAYIM after Hebrew.
            0x5F3 | 0x5F4 => before.is_some_and(|c| matches!(c, 0x590..=0x5FF | 0xFB1D..=0xFB4F)),
            0x30FB => {
                katakana_dot = true;
                true
            }
            0x660..=0x669 => {
                arabic_digits = true;
                true
            }
            0x6F0..=0x6F9 => {
                extended_digits = true;
                true
            }
            // 2.6: the exceptions DISALLOWED.
            0x640 | 0x7FA | 0x302E | 0x302F | 0x3031..=0x3035 | 0x303B => false,
            _ => !never_valid(c),
        };
        if !allowed {
            return false;
        }
        kana_or_han |= kana_or_han_script(c);
    }
    // A.7: a KATAKANA MIDDLE DOT with Hiragana, Katakana or Han; A.8, A.9: one kind of Arabic
    // digits.
    (kana_or_han || !katakana_dot) && !(arabic_digits && extended_digits)
}

/// Whether `c` is of the Hiragana, Katakana or Han script, but the KATAKANA MIDDLE DOT.
fn kana_or_han_script(c: u32) -> bool {
    c != 0x30FB
        && matches!(
            c,
            0x2E80..=0x2FDF
                | 0x3005
                | 0x3007
                | 0x3021..=0x3029
                | 0x3038..=0x303B
                | 0x3041..=0x30FF
                | 0x31F0..=0x31FF
                | 0x3400..=0x4DBF
                | 0x4E00..=0x9FFF
                | 0xF900..=0xFAFF
                | 0x1_B000..=0x1_B16F
                | 0x2_0000..=0x3_FFFF
        )
}

/// Whether `c` is in a block that holds no letter, mark or digit a label may take: controls,
/// Latin-1's signs (with the ordinal and micro signs, which IDNA2008 refuses too), punctuation,
/// symbols, emoji, surrogates, private use, tags, the planes nothing is assigned in yet and the
/// noncharacters.
fn never_valid(c: u32) -> bool {
    c & 0xFFFE == 0xFFFE
        || matches!(
            c,
            0x80..=0xBF
                | 0xD7
                | 0xF7
                | 0x2000..=0x2070
                | 0x20A0..=0x20CF
                | 0x2185..=0x2BFF
                | 0x2E00..=0x2E2E
                | 0x2E30..=0x3004
                | 0x3200..=0x33FF
                | 0xD800..=0xF8FF
                | 0xFDD0..=0xFDEF
                | 0xFFF0..=0xFFFF
                | 0x1_EEBC..=0x1_FBEF
                | 0x1_FBFA..=0x1_FFFF
                | 0x3_23B0..=0xE_00FF
                | 0xE_01F0..=0x10_FFFF
        )
}
//! IP addresses: IPv4's dotted quad (RFC 2673's `dotted-quad`) and IPv6's text form (RFC 4291,
//! section 2.2), with no zone and no prefix.

/// Four decimal octets, 0 to 255, none with a leading zero.
pub(super) fn ipv4(text: &[u8]) -> bool {
    let Some(mut rest) = octet(text) else {
        return false;
    };
    for _ in 0..3 {
        rest = match rest.split_first() {
            Some((b'.', after)) => match octet(after) {
                Some(after) => after,
                None => return false,
            },
            _ => return false,
        };
    }
    rest.is_empty()
}

/// What follows the octet `text` starts with: its longest run of digits, 255 at most, no `0`
/// before another digit (which the caller then finds where a `.` or the end must be).
#[inline(always)]
fn octet(text: &[u8]) -> Option<&[u8]> {
    match *text {
        [b'0', ref rest @ ..] => Some(rest),
        [
            hundreds @ b'1'..=b'9',
            tens @ b'0'..=b'9',
            ones @ b'0'..=b'9',
            ref rest @ ..,
        ] => ((hundreds, tens, ones) <= (b'2', b'5', b'5')).then_some(rest),
        [b'1'..=b'9', b'0'..=b'9', ref rest @ ..] | [b'1'..=b'9', ref rest @ ..] => Some(rest),
        _ => None,
    }
}

/// Eight groups of one to four hex digits, the last two of which may be an IPv4 address, and
/// one `::` at most in place of one group of zeros or more: read in one pass.
pub(super) fn ipv6(text: &[u8]) -> bool {
    let (mut at, mut compressed) = match text {
        [b':', b':', ..] => (2, true),
        _ => (0, false),
    };
    let mut groups = 0;
    while at < text.len() && groups < 8 {
        let rest = text.get(at..).unwrap_or_default();
        let digits = rest
            .iter()
            .take(5)
            .take_while(|c| c.is_ascii_hexdigit())
            .count();
        if rest.get(digits) == Some(&b'.') {
            // An IPv4 address ends the text, as two groups.
            return ipv4(rest) && if compressed { groups <= 5 } else { groups == 6 };
        }
        if digits == 0 || digits > 4 {
            return false;
        }
        groups += 1;
        at += digits;
        match text.get(at..).unwrap_or_default() {
            [] => break,
            [b':', b':', ..] if !compressed => {
                compressed = true;
                at += 2;
            }
            [b':', _, ..] if text.get(at + 1) != Some(&b':') => at += 1,
            _ => return false,
        }
    }
    at == text.len() && if compressed { groups <= 7 } else { groups == 8 }
}
//! The few Unicode facts a hostname's A-label is checked with (`idna.rs`), from Unicode 15.1.0:
//! where the combining marks are, and the viramas. Written by a script from Python's `unicodedata`:
//! the marks are the general categories Mn, Mc and Me, the viramas the canonical combining
//! class 9.

/// Where the marks start and stop: a code point is a mark when an odd number of these are at or
/// below it.
const MARKS: [u32; 620] = [
    0x0300, 0x0370, 0x0483, 0x048A, 0x0591, 0x05BE, 0x05BF, 0x05C0, 0x05C1, 0x05C3, 0x05C4, 0x05C6,
    0x05C7, 0x05C8, 0x0610, 0x061B, 0x064B, 0x0660, 0x0670, 0x0671, 0x06D6, 0x06DD, 0x06DF, 0x06E5,
    0x06E7, 0x06E9, 0x06EA, 0x06EE, 0x0711, 0x0712, 0x0730, 0x074B, 0x07A6, 0x07B1, 0x07EB, 0x07F4,
    0x07FD, 0x07FE, 0x0816, 0x081A, 0x081B, 0x0824, 0x0825, 0x0828, 0x0829, 0x082E, 0x0859, 0x085C,
    0x0898, 0x08A0, 0x08CA, 0x08E2, 0x08E3, 0x0904, 0x093A, 0x093D, 0x093E, 0x0950, 0x0951, 0x0958,
    0x0962, 0x0964, 0x0981, 0x0984, 0x09BC, 0x09BD, 0x09BE, 0x09C5, 0x09C7, 0x09C9, 0x09CB, 0x09CE,
    0x09D7, 0x09D8, 0x09E2, 0x09E4, 0x09FE, 0x09FF, 0x0A01, 0x0A04, 0x0A3C, 0x0A3D, 0x0A3E, 0x0A43,
    0x0A47, 0x0A49, 0x0A4B, 0x0A4E, 0x0A51, 0x0A52, 0x0A70, 0x0A72, 0x0A75, 0x0A76, 0x0A81, 0x0A84,
    0x0ABC, 0x0ABD, 0x0ABE, 0x0AC6, 0x0AC7, 0x0ACA, 0x0ACB, 0x0ACE, 0x0AE2, 0x0AE4, 0x0AFA, 0x0B00,
    0x0B01, 0x0B04, 0x0B3C, 0x0B3D, 0x0B3E, 0x0B45, 0x0B47, 0x0B49, 0x0B4B, 0x0B4E, 0x0B55, 0x0B58,
    0x0B62, 0x0B64, 0x0B82, 0x0B83, 0x0BBE, 0x0BC3, 0x0BC6, 0x0BC9, 0x0BCA, 0x0BCE, 0x0BD7, 0x0BD8,
    0x0C00, 0x0C05, 0x0C3C, 0x0C3D, 0x0C3E, 0x0C45, 0x0C46, 0x0C49, 0x0C4A, 0x0C4E, 0x0C55, 0x0C57,
    0x0C62, 0x0C64, 0x0C81, 0x0C84, 0x0CBC, 0x0CBD, 0x0CBE, 0x0CC5, 0x0CC6, 0x0CC9, 0x0CCA, 0x0CCE,
    0x0CD5, 0x0CD7, 0x0CE2, 0x0CE4, 0x0CF3, 0x0CF4, 0x0D00, 0x0D04, 0x0D3B, 0x0D3D, 0x0D3E, 0x0D45,
    0x0D46, 0x0D49, 0x0D4A, 0x0D4E, 0x0D57, 0x0D58, 0x0D62, 0x0D64, 0x0D81, 0x0D84, 0x0DCA, 0x0DCB,
    0x0DCF, 0x0DD5, 0x0DD6, 0x0DD7, 0x0DD8, 0x0DE0, 0x0DF2, 0x0DF4, 0x0E31, 0x0E32, 0x0E34, 0x0E3B,
    0x0E47, 0x0E4F, 0x0EB1, 0x0EB2, 0x0EB4, 0x0EBD, 0x0EC8, 0x0ECF, 0x0F18, 0x0F1A, 0x0F35, 0x0F36,
    0x0F37, 0x0F38, 0x0F39, 0x0F3A, 0x0F3E, 0x0F40, 0x0F71, 0x0F85, 0x0F86, 0x0F88, 0x0F8D, 0x0F98,
    0x0F99, 0x0FBD, 0x0FC6, 0x0FC7, 0x102B, 0x103F, 0x1056, 0x105A, 0x105E, 0x1061, 0x1062, 0x1065,
    0x1067, 0x106E, 0x1071, 0x1075, 0x1082, 0x108E, 0x108F, 0x1090, 0x109A, 0x109E, 0x135D, 0x1360,
    0x1712, 0x1716, 0x1732, 0x1735, 0x1752, 0x1754, 0x1772, 0x1774, 0x17B4, 0x17D4, 0x17DD, 0x17DE,
    0x180B, 0x180E, 0x180F, 0x1810, 0x1885, 0x1887, 0x18A9, 0x18AA, 0x1920, 0x192C, 0x1930, 0x193C,
    0x1A17, 0x1A1C, 0x1A55, 0x1A5F, 0x1A60, 0x1A7D, 0x1A7F, 0x1A80, 0x1AB0, 0x1ACF, 0x1B00, 0x1B05,
    0x1B34, 0x1B45, 0x1B6B, 0x1B74, 0x1B80, 0x1B83, 0x1BA1, 0x1BAE, 0x1BE6, 0x1BF4, 0x1C24, 0x1C38,
    0x1CD0, 0x1CD3, 0x1CD4, 0x1CE9, 0x1CED, 0x1CEE, 0x1CF4, 0x1CF5, 0x1CF7, 0x1CFA, 0x1DC0, 0x1E00,
    0x20D0, 0x20F1, 0x2CEF, 0x2CF2, 0x2D7F, 0x2D80, 0x2DE0, 0x2E00, 0x302A, 0x3030, 0x3099, 0x309B,
    0xA66F, 0xA673, 0xA674, 0xA67E, 0xA69E, 0xA6A0, 0xA6F0, 0xA6F2, 0xA802, 0xA803, 0xA806, 0xA807,
    0xA80B, 0xA80C, 0xA823, 0xA828, 0xA82C, 0xA82D, 0xA880, 0xA882, 0xA8B4, 0xA8C6, 0xA8E0, 0xA8F2,
    0xA8FF, 0xA900, 0xA926, 0xA92E, 0xA947, 0xA954, 0xA980, 0xA984, 0xA9B3, 0xA9C1, 0xA9E5, 0xA9E6,
    0xAA29, 0xAA37, 0xAA43, 0xAA44, 0xAA4C, 0xAA4E, 0xAA7B, 0xAA7E, 0xAAB0, 0xAAB1, 0xAAB2, 0xAAB5,
    0xAAB7, 0xAAB9, 0xAABE, 0xAAC0, 0xAAC1, 0xAAC2, 0xAAEB, 0xAAF0, 0xAAF5, 0xAAF7, 0xABE3, 0xABEB,
    0xABEC, 0xABEE, 0xFB1E, 0xFB1F, 0xFE00, 0xFE10, 0xFE20, 0xFE30, 0x101FD, 0x101FE, 0x102E0,
    0x102E1, 0x10376, 0x1037B, 0x10A01, 0x10A04, 0x10A05, 0x10A07, 0x10A0C, 0x10A10, 0x10A38,
    0x10A3B, 0x10A3F, 0x10A40, 0x10AE5, 0x10AE7, 0x10D24, 0x10D28, 0x10EAB, 0x10EAD, 0x10EFD,
    0x10F00, 0x10F46, 0x10F51, 0x10F82, 0x10F86, 0x11000, 0x11003, 0x11038, 0x11047, 0x11070,
    0x11071, 0x11073, 0x11075, 0x1107F, 0x11083, 0x110B0, 0x110BB, 0x110C2, 0x110C3, 0x11100,
    0x11103, 0x11127, 0x11135, 0x11145, 0x11147, 0x11173, 0x11174, 0x11180, 0x11183, 0x111B3,
    0x111C1, 0x111C9, 0x111CD, 0x111CE, 0x111D0, 0x1122C, 0x11238, 0x1123E, 0x1123F, 0x11241,
    0x11242, 0x112DF, 0x112EB, 0x11300, 0x11304, 0x1133B, 0x1133D, 0x1133E, 0x11345, 0x11347,
    0x11349, 0x1134B, 0x1134E, 0x11357, 0x11358, 0x11362, 0x11364, 0x11366, 0x1136D, 0x11370,
    0x11375, 0x11435, 0x11447, 0x1145E, 0x1145F, 0x114B0, 0x114C4, 0x115AF, 0x115B6, 0x115B8,
    0x115C1, 0x115DC, 0x115DE, 0x11630, 0x11641, 0x116AB, 0x116B8, 0x1171D, 0x1172C, 0x1182C,
    0x1183B, 0x11930, 0x11936, 0x11937, 0x11939, 0x1193B, 0x1193F, 0x11940, 0x11941, 0x11942,
    0x11944, 0x119D1, 0x119D8, 0x119DA, 0x119E1, 0x119E4, 0x119E5, 0x11A01, 0x11A0B, 0x11A33,
    0x11A3A, 0x11A3B, 0x11A3F, 0x11A47, 0x11A48, 0x11A51, 0x11A5C, 0x11A8A, 0x11A9A, 0x11C2F,
    0x11C37, 0x11C38, 0x11C40, 0x11C92, 0x11CA8, 0x11CA9, 0x11CB7, 0x11D31, 0x11D37, 0x11D3A,
    0x11D3B, 0x11D3C, 0x11D3E, 0x11D3F, 0x11D46, 0x11D47, 0x11D48, 0x11D8A, 0x11D8F, 0x11D90,
    0x11D92, 0x11D93, 0x11D98, 0x11EF3, 0x11EF7, 0x11F00, 0x11F02, 0x11F03, 0x11F04, 0x11F34,
    0x11F3B, 0x11F3E, 0x11F43, 0x13440, 0x13441, 0x13447, 0x13456, 0x16AF0, 0x16AF5, 0x16B30,
    0x16B37, 0x16F4F, 0x16F50, 0x16F51, 0x16F88, 0x16F8F, 0x16F93, 0x16FE4, 0x16FE5, 0x16FF0,
    0x16FF2, 0x1BC9D, 0x1BC9F, 0x1CF00, 0x1CF2E, 0x1CF30, 0x1CF47, 0x1D165, 0x1D16A, 0x1D16D,
    0x1D173, 0x1D17B, 0x1D183, 0x1D185, 0x1D18C, 0x1D1AA, 0x1D1AE, 0x1D242, 0x1D245, 0x1DA00,
    0x1DA37, 0x1DA3B, 0x1DA6D, 0x1DA75, 0x1DA76, 0x1DA84, 0x1DA85, 0x1DA9B, 0x1DAA0, 0x1DAA1,
    0x1DAB0, 0x1E000, 0x1E007, 0x1E008, 0x1E019, 0x1E01B, 0x1E022, 0x1E023, 0x1E025, 0x1E026,
    0x1E02B, 0x1E08F, 0x1E090, 0x1E130, 0x1E137, 0x1E2AE, 0x1E2AF, 0x1E2EC, 0x1E2F0, 0x1E4EC,
    0x1E4F0, 0x1E8D0, 0x1E8D7, 0x1E944, 0x1E94B, 0xE0100, 0xE01F0,
];

/// The viramas, which a ZERO WIDTH JOINER may follow (RFC 5892, A.2).
const VIRAMAS: [u32; 65] = [
    0x094D, 0x09CD, 0x0A4D, 0x0ACD, 0x0B4D, 0x0BCD, 0x0C4D, 0x0CCD, 0x0D3B, 0x0D3C, 0x0D4D, 0x0DCA,
    0x0E3A, 0x0EBA, 0x0F84, 0x1039, 0x103A, 0x1714, 0x1715, 0x1734, 0x17D2, 0x1A60, 0x1B44, 0x1BAA,
    0x1BAB, 0x1BF2, 0x1BF3, 0x2D7F, 0xA806, 0xA82C, 0xA8C4, 0xA953, 0xA9C0, 0xAAF6, 0xABED,
    0x10A3F, 0x11046, 0x11070, 0x1107F, 0x110B9, 0x11133, 0x11134, 0x111C0, 0x11235, 0x112EA,
    0x1134D, 0x11442, 0x114C2, 0x115BF, 0x1163F, 0x116B6, 0x1172B, 0x11839, 0x1193D, 0x1193E,
    0x119E0, 0x11A34, 0x11A47, 0x11A99, 0x11C3F, 0x11D44, 0x11D45, 0x11D97, 0x11F41, 0x11F42,
];

/// Whether `c` is a combining mark, which no label may start with (RFC 5891, 4.2.3.2).
pub(super) fn is_mark(c: u32) -> bool {
    MARKS.partition_point(|&start| start <= c) % 2 == 1
}

/// Whether `c` is a virama.
pub(super) fn is_virama(c: u32) -> bool {
    VIRAMAS.binary_search(&c).is_ok()
}
//! JSON pointers (RFC 6901) and relative JSON pointers (draft-bhutton-relative-json-pointer-00).

/// Empty, or `/` and reference tokens, each `~` in them followed by `0` or `1`.
pub(super) fn json_pointer(text: &[u8]) -> bool {
    match text.split_first() {
        None => true,
        Some((b'/', tokens)) => escapes_ok(tokens),
        Some(_) => false,
    }
}

/// A number of levels up (no leading zero), then `#` or a JSON pointer.
pub(super) fn relative(text: &[u8]) -> bool {
    let digits = text.iter().take_while(|c| c.is_ascii_digit()).count();
    let (levels, rest) = text.split_at_checked(digits).unwrap_or_default();
    let number = matches!(levels, [b'0'] | [b'1'..=b'9', ..]);
    number && (rest == b"#" || json_pointer(rest))
}

/// Whether every `~` is followed by `0` or `1`.
fn escapes_ok(tokens: &[u8]) -> bool {
    let mut rest = tokens;
    while let Some(at) = rest.iter().position(|&c| c == b'~') {
        match rest.get(at + 1..) {
            Some([b'0' | b'1', after @ ..]) => rest = after,
            _ => return false,
        }
    }
    true
}
//! URI templates (RFC 6570, section 2): literals, and expressions in braces.

use super::{code_point, iprivate, percent_encoded, ucschar};

/// Literals and `{expressions}`, each expression an optional operator and one variable or more,
/// separated by commas.
pub(super) fn uri_template(text: &[u8]) -> bool {
    let mut rest = text;
    loop {
        while let Some((&byte, after)) = rest.split_first()
            && LITERALS[usize::from(byte)]
        {
            rest = after;
        }
        let Some((&byte, after)) = rest.split_first() else {
            return true;
        };
        rest = match byte {
            b'{' => match expression(after) {
                Some(after) => after,
                None => return false,
            },
            b'%' if percent_encoded(rest) => rest.get(3..).unwrap_or_default(),
            0x80..=0xFF => match code_point(rest) {
                Some((point, length)) if ucschar(point) || iprivate(point) => {
                    rest.get(length..).unwrap_or_default()
                }
                _ => return false,
            },
            _ => return false,
        };
    }
}

/// The ASCII literals (with the apostrophe RFC 6570's erratum 6937 admits); the bytes beyond
/// ASCII are read as code points.
const LITERALS: [bool; 256] = {
    let mut table = [false; 256];
    let mut byte: u8 = 0x21;
    while byte < 0x7F {
        table[byte as usize] = !matches!(
            byte,
            b'"' | b'%' | b'<' | b'>' | b'\\' | b'^' | b'`' | b'{' | b'|' | b'}'
        );
        byte += 1;
    }
    table
};

/// What follows an expression's `}`, `None` when it is not one.
fn expression(text: &[u8]) -> Option<&[u8]> {
    let mut rest = match text.split_first() {
        Some((
            b'+' | b'#' | b'.' | b'/' | b';' | b'?' | b'&' | b'=' | b',' | b'!' | b'@' | b'|',
            after,
        )) => after,
        _ => text,
    };
    loop {
        rest = modifier(variable(rest)?)?;
        match rest.split_first()? {
            (b',', after) => rest = after,
            (b'}', after) => return Some(after),
            _ => return None,
        }
    }
}

/// What follows a variable's name: characters, joined by single dots.
fn variable(text: &[u8]) -> Option<&[u8]> {
    let mut rest = text;
    loop {
        rest = match rest.split_first() {
            Some((b'_' | b'0'..=b'9' | b'a'..=b'z' | b'A'..=b'Z', after)) => after,
            Some((b'%', _)) if percent_encoded(rest) => rest.get(3..)?,
            _ => return None,
        };
        // More characters, or a dot before one.
        rest = match rest.split_first() {
            Some((b'.', after)) => after,
            Some((b'_' | b'0'..=b'9' | b'a'..=b'z' | b'A'..=b'Z' | b'%', _)) => rest,
            _ => return Some(rest),
        };
    }
}

/// What follows a variable's modifier: `*`, or `:` and a length of 1 to 9999, or none.
fn modifier(text: &[u8]) -> Option<&[u8]> {
    match text.split_first() {
        Some((b'*', after)) => Some(after),
        Some((b':', after)) => {
            let digits = after.iter().take_while(|c| c.is_ascii_digit()).count();
            let starts_well = after.first().is_some_and(|&c| c != b'0');
            (starts_well && (1..=4).contains(&digits)).then(|| after.get(digits..))?
        }
        _ => Some(text),
    }
}
//! RFC 3339's dates and times: `full-date`, `full-time`, `date-time`, and Appendix A's
//! `duration`.

use super::two_digits;

/// `YYYY-MM-DD`, a day the calendar has.
pub(super) fn date(text: &[u8]) -> bool {
    let &[y0, y1, y2, y3, b'-', m0, m1, b'-', d0, d1] = text else {
        return false;
    };
    let (Some(century), Some(years), Some(month), Some(day)) = (
        two_digits(y0, y1),
        two_digits(y2, y3),
        two_digits(m0, m1),
        two_digits(d0, d1),
    ) else {
        return false;
    };
    let year = u16::from(century) * 100 + u16::from(years);
    day >= 1 && day <= days_in(month, year)
}

/// The days of `month` in `year`, none for a month that is not one.
fn days_in(month: u8, year: u16) -> u8 {
    match month {
        1 | 3 | 5 | 7 | 8 | 10 | 12 => 31,
        4 | 6 | 9 | 11 => 30,
        2 if year.is_multiple_of(4) && (!year.is_multiple_of(100) || year.is_multiple_of(400)) => {
            29
        }
        2 => 28,
        _ => 0,
    }
}

/// `HH:MM:SS[.frac]` and its offset, `Z` or `±HH:MM`; a second 60 only in the last minute of a
/// UTC day, the leap second.
pub(super) fn time(text: &[u8]) -> bool {
    let &[h0, h1, b':', m0, m1, b':', s0, s1, ref rest @ ..] = text else {
        return false;
    };
    let (Some(hour), Some(minute), Some(second)) =
        (two_digits(h0, h1), two_digits(m0, m1), two_digits(s0, s1))
    else {
        return false;
    };
    if hour > 23 || minute > 59 || second > 60 {
        return false;
    }
    let rest = match rest.split_first() {
        Some((b'.', fraction)) => {
            let digits = fraction.iter().take_while(|c| c.is_ascii_digit()).count();
            if digits == 0 {
                return false;
            }
            fraction.get(digits..).unwrap_or_default()
        }
        _ => rest,
    };
    let Some(east) = offset(rest) else {
        return false;
    };
    let utc = (i16::from(hour) * 60 + i16::from(minute) - east).rem_euclid(24 * 60);
    second < 60 || utc == 23 * 60 + 59
}

/// The minutes east of UTC an offset says, `None` when it is not one.
fn offset(text: &[u8]) -> Option<i16> {
    match *text {
        [b'Z' | b'z'] => Some(0),
        [sign @ (b'+' | b'-'), h0, h1, b':', m0, m1] => {
            let (hours, minutes) = (two_digits(h0, h1)?, two_digits(m0, m1)?);
            if hours > 23 || minutes > 59 {
                return None;
            }
            let east = i16::from(hours) * 60 + i16::from(minutes);
            Some(if sign == b'-' { -east } else { east })
        }
        _ => None,
    }
}

/// A date and a time, joined by `T` (in either case).
pub(super) fn date_time(text: &[u8]) -> bool {
    let Some((day, rest)) = text.split_at_checked(10) else {
        return false;
    };
    match rest.split_first() {
        Some((b'T' | b't', clock)) => date(day) && time(clock),
        _ => false,
    }
}

/// `P`, then weeks alone, or a date's years, months and days and a time's hours, minutes and
/// seconds after `T`, each unit following the one before it with none skipped.
pub(super) fn duration(text: &[u8]) -> bool {
    let Some(rest) = text.strip_prefix(b"P") else {
        return false;
    };
    let (date, time) = match rest.iter().position(|&c| c == b'T') {
        Some(at) => (
            rest.get(..at).unwrap_or_default(),
            Some(rest.get(at + 1..).unwrap_or_default()),
        ),
        None => (rest, None),
    };
    if let Some(weeks) = date.strip_suffix(b"W") {
        return time.is_none() && !weeks.is_empty() && weeks.iter().all(u8::is_ascii_digit);
    }
    match time {
        Some(time) => !time.is_empty() && units(date, *b"YMD") && units(time, *b"HMS"),
        None => !date.is_empty() && units(date, *b"YMD"),
    }
}

/// Whether `part` is numbers with their units, the units a run of `order` with none skipped.
fn units(part: &[u8], order: [u8; 3]) -> bool {
    let mut last = None;
    let mut rest = part;
    while !rest.is_empty() {
        let digits = rest.iter().take_while(|c| c.is_ascii_digit()).count();
        let unit = rest
            .get(digits)
            .and_then(|u| order.iter().position(|o| o == u));
        let (true, Some(unit)) = (digits > 0, unit) else {
            return false;
        };
        if last.is_some_and(|last: usize| unit != last + 1) {
            return false;
        }
        last = Some(unit);
        rest = rest.get(digits + 1..).unwrap_or_default();
    }
    true
}
//! URIs (RFC 3986) and IRIs (RFC 3987), absolute or references, read in one pass: each part
//! scanned until a byte its class does not take, which must be the next part's delimiter. ASCII
//! goes through a table of classes, an IRI's code points beyond it by range.

use super::ip::ipv6;
use super::{code_point, iprivate, percent_encoded, ucschar};

/// Which characters beyond ASCII a URI takes.
#[derive(Clone, Copy)]
pub(super) enum Chars {
    /// None: a URI.
    Ascii,
    /// RFC 3987's `ucschar`, and `iprivate` in the query: an IRI.
    Unicode,
}

/// An ASCII byte's classes, as bits: what each part of a URI takes.
const REG_NAME: u8 = 1;
const USERINFO: u8 = 2;
/// A relative reference's first segment, which takes no `:`.
const SEGMENT_NC: u8 = 4;
const PATH: u8 = 8;
const QUERY: u8 = 16;
const SCHEME: u8 = 32;
/// Not a class of ASCII: the query of an IRI, which takes `iprivate` too.
const PRIVATE: u8 = 64;

const CLASSES: [u8; 256] = {
    let mut table = [0; 256];
    let mut byte: u8 = 0;
    while byte < 128 {
        let unreserved = byte.is_ascii_alphanumeric() || matches!(byte, b'-' | b'.' | b'_' | b'~');
        let sub_delim = matches!(
            byte,
            b'!' | b'$' | b'&' | b'\'' | b'(' | b')' | b'*' | b'+' | b',' | b';' | b'='
        );
        let mut class = if unreserved || sub_delim {
            REG_NAME | USERINFO | SEGMENT_NC | PATH | QUERY
        } else {
            match byte {
                b':' => USERINFO | PATH | QUERY,
                b'@' => SEGMENT_NC | PATH | QUERY,
                b'/' => PATH | QUERY,
                b'?' => QUERY,
                _ => 0,
            }
        };
        if byte.is_ascii_alphanumeric() || matches!(byte, b'+' | b'-' | b'.') {
            class |= SCHEME;
        }
        table[byte as usize] = class;
        byte += 1;
    }
    table
};

/// `scheme:` and the rest: an absolute URI (which may have a fragment, as draft 2020-12 has it).
pub(super) fn absolute(text: &[u8], chars: Chars) -> bool {
    let colon = scheme_end(text);
    text.get(colon) == Some(&b':')
        && text.first().is_some_and(u8::is_ascii_alphabetic)
        && hier(text, colon + 1, chars)
}

/// An absolute URI, or a relative reference, whose first segment takes no `:`.
pub(super) fn reference(text: &[u8], chars: Chars) -> bool {
    if let Some(b'/' | b'?' | b'#') | None = text.first() {
        return hier(text, 0, chars);
    }
    let colon = scheme_end(text);
    if text.get(colon) == Some(&b':') {
        return colon > 0 && absolute(text, chars);
    }
    // The scheme's characters are a segment's too: the first segment goes on from there.
    let end = scan(text, colon, SEGMENT_NC, chars);
    match text.get(end) {
        Some(b':') => false,
        _ if end == 0 => hier(text, 0, chars),
        _ => rest(text, end, chars),
    }
}

/// Where the characters a scheme takes stop.
fn scheme_end(text: &[u8]) -> usize {
    run(text, 0, SCHEME)
}

/// Where, from `at`, the ASCII bytes of `class` stop: a plain loop, which even a build for
/// size keeps tight.
#[inline(always)]
fn run(text: &[u8], mut at: usize, class: u8) -> usize {
    while let Some(&byte) = text.get(at)
        && class_of(byte) & class != 0
    {
        at += 1;
    }
    at
}

/// From `at`: `//` and an authority then a path, or a path alone; then the query and fragment.
fn hier(text: &[u8], at: usize, chars: Chars) -> bool {
    if text.get(at..).is_some_and(|hier| hier.starts_with(b"//")) {
        authority(text, at + 2, chars).is_some_and(|end| rest(text, end, chars))
    } else {
        rest(text, at, chars)
    }
}

/// From `at`: a path, then `?` and a query, then `#` and a fragment, then nothing.
fn rest(text: &[u8], at: usize, chars: Chars) -> bool {
    // A URI's query takes what its path does and `?`: one scan reads both.
    let path = match chars {
        Chars::Ascii => QUERY,
        Chars::Unicode => PATH,
    };
    let mut at = scan(text, at, path, chars);
    if text.get(at) == Some(&b'?') {
        at = scan(text, at + 1, QUERY | PRIVATE, chars);
    }
    if text.get(at) == Some(&b'#') {
        at = scan(text, at + 1, QUERY, chars);
    }
    at == text.len()
}

/// `[userinfo@]host[:port]` from `start`, the host a name or an IP literal in brackets: where it
/// ends, at a `/`, `?`, `#` or the end; `None` when it is not one.
fn authority(text: &[u8], start: usize, chars: Chars) -> Option<usize> {
    let mut host = start;
    let mut end = scan(text, start, REG_NAME, chars);
    match text.get(end) {
        Some(b'@') => host = end + 1,
        Some(b':') => {
            let after = scan(text, end, USERINFO, chars);
            if text.get(after) == Some(&b'@') {
                host = after + 1;
            }
        }
        _ => {}
    }
    if text.get(host) == Some(&b'[') {
        let literal = text.get(host + 1..)?;
        let close = literal.iter().position(|&c| c == b']')?;
        ip_literal(literal.get(..close)?).then_some(())?;
        end = host + close + 2;
    } else if host != start {
        end = scan(text, host, REG_NAME, chars);
    }
    if text.get(end) == Some(&b':') {
        let port = text.get(end + 1..)?;
        end += 1 + port.iter().take_while(|c| c.is_ascii_digit()).count();
    }
    match text.get(end) {
        None | Some(b'/' | b'?' | b'#') => Some(end),
        Some(_) => None,
    }
}

/// An IPv6 address, or `v`, hex digits, `.` and what an `IPvFuture` takes.
fn ip_literal(address: &[u8]) -> bool {
    if let [b'v' | b'V', rest @ ..] = address
        && let Some(dot) = rest.iter().position(|&c| c == b'.')
        && let Some((version, name)) = rest.split_at_checked(dot)
    {
        let name = name.get(1..).unwrap_or_default();
        return !version.is_empty()
            && version.iter().all(u8::is_ascii_hexdigit)
            && !name.is_empty()
            && name.iter().all(|&c| class_of(c) & USERINFO != 0);
    }
    ipv6(address)
}

/// The classes `byte` is of.
#[inline(always)]
fn class_of(byte: u8) -> u8 {
    CLASSES[usize::from(byte)]
}

/// Where, from `at`, the characters of `class` stop: those of the class, a percent-encoded byte,
/// and a code point beyond ASCII that `chars` takes there.
fn scan(text: &[u8], mut at: usize, class: u8, chars: Chars) -> usize {
    loop {
        at = run(text, at, class);
        let Some(&byte) = text.get(at) else {
            return at;
        };
        if byte != b'%' && byte < 0x80 {
            return at;
        }
        let rest = text.get(at..).unwrap_or_default();
        let length = match (byte, chars) {
            (b'%', _) if percent_encoded(rest) => 3,
            (0x80..=0xFF, Chars::Unicode) => match code_point(rest) {
                Some((point, length))
                    if ucschar(point) || class & PRIVATE != 0 && iprivate(point) =>
                {
                    length
                }
                _ => return at,
            },
            _ => return at,
        };
        at += length;
    }
}
//! A hash of JSON that agrees with its equality (`1` and `1.0` hash alike; an object's fields in
//! any order), for what compares a value with many: `uniqueItems` over a long list, and `enum`
//! with many options, each a table looked up once instead of every option compared.

use serde_json::Value;

use crate::node::Property;
use crate::number::{exact, json_eq, whole};
use crate::text::same_text;

/// Lists this long or shorter are compared item by item: hashing costs more than it saves.
const SHORT: usize = 16;

/// The hash of `value`.
pub(crate) fn hash(value: &Value) -> u64 {
    match value {
        Value::Null => mix(1, 0),
        Value::Bool(b) => mix(2, u64::from(*b)),
        Value::Number(n) => {
            let float = n.as_f64().unwrap_or(0.0);
            match whole(n).or_else(|| exact(float)) {
                Some(i) => {
                    let [low, high] = halves(i);
                    mix(mix(3, low), high)
                }
                None => mix(4, float.to_bits()),
            }
        }
        Value::String(text) => bytes(5, text.as_bytes()),
        Value::Array(items) => items
            .iter()
            .fold(mix(6, items.len() as u64), |h, item| mix(h, hash(item))),
        // A sum of each field's hash: the same whatever order the fields come in.
        Value::Object(fields) => fields
            .iter()
            .fold(mix(7, fields.len() as u64), |h, (k, v)| {
                h.wrapping_add(mix(bytes(8, k.as_bytes()), hash(v)))
            }),
    }
}

/// An integer's two words, low first.
fn halves(i: i128) -> [u64; 2] {
    let bytes = i.to_le_bytes();
    let mut words = [0; 2];
    for (word, chunk) in words.iter_mut().zip(bytes.as_chunks::<8>().0) {
        *word = u64::from_le_bytes(*chunk);
    }
    words
}

#[inline]
fn mix(h: u64, word: u64) -> u64 {
    (h ^ word)
        .wrapping_mul(0x9E37_79B9_7F4A_7C15)
        .rotate_left(29)
        .wrapping_add(0x632B_E59B_D9B4_E019)
}

#[inline]
fn bytes(seed: u64, text: &[u8]) -> u64 {
    let (chunks, rest) = text.as_chunks::<8>();
    let mut h = mix(seed, text.len() as u64);
    for chunk in chunks {
        h = mix(h, u64::from_le_bytes(*chunk));
    }
    let mut tail = [0; 8];
    if let Some(room) = tail.get_mut(..rest.len()) {
        room.copy_from_slice(rest);
    }
    mix(h, u64::from_le_bytes(tail))
}

/// The first item that repeats an earlier one, with the earliest it repeats, by their places.
pub(crate) fn duplicate(items: &[Value]) -> Option<(usize, usize)> {
    /// The half of a slot that is a hash's top half; the other is a place plus one.
    const TAG: u64 = 0xFFFF_FFFF_0000_0000;
    // A place is kept in half a word: a list too long for that is compared as a short one is.
    if items.len() <= SHORT || u32::try_from(items.len()).is_err() {
        return (items.iter().enumerate().skip(1)).find_map(|(second, b)| {
            (items.iter().take(second))
                .position(|a| json_eq(a, b))
                .map(|first| (first, second))
        });
    }
    // An open-addressed set of the items seen, each slot one word (half a hash, and a place
    // plus one): one pass, each item looked up once, no sort, and half the table to clear.
    let size = items.len().checked_mul(2)?.checked_next_power_of_two()?;
    let mask = size - 1;
    let mut slots: Vec<u64> = vec![0; size];
    for (second, item) in items.iter().enumerate() {
        // A string, what most lists hold, is hashed where it stands, as `hash` hashes it.
        let h = match item.as_str() {
            Some(text) => bytes(5, text.as_bytes()),
            None => hash(item),
        };
        let mut at = slot(h, mask);
        loop {
            let slot = slots.get_mut(at)?;
            let first = usize::try_from(*slot & !TAG).ok()?;
            if first == 0 {
                *slot = (h & TAG) | u64::try_from(second + 1).ok()?;
                break;
            }
            if *slot & TAG == h & TAG && same(items, first - 1, second) {
                return Some((first - 1, second));
            }
            at = (at + 1) & mask;
        }
    }
    None
}

/// The slot of hash `h` in a table of `mask + 1` slots, a power of two. Fibonacci hashing: the
/// product's top bits, spread however alike the hashes are (short strings differ in few bits).
fn slot(h: u64, mask: usize) -> usize {
    let bits = mask.count_ones();
    let top = match bits {
        0 => 0,
        bits => h.wrapping_mul(0x9E37_79B9_7F4A_7C15) >> (64 - bits),
    };
    usize::try_from(top).unwrap_or(0) & mask
}

fn same(items: &[Value], a: usize, b: usize) -> bool {
    matches!((items.get(a), items.get(b)), (Some(a), Some(b)) if json_eq(a, b))
}

/// `enum`'s options as a table of their hashes, open addressed: a value is looked up once.
pub(crate) struct Table {
    /// Each slot a hash and its option's place plus one; none for an empty slot.
    slots: Box<[(u64, u32)]>,
}

impl Table {
    /// A table of `options`, or none where they are few enough to compare one by one.
    pub(crate) fn of(options: &[Value]) -> Option<Self> {
        let len = u32::try_from(options.len()).ok()?;
        if options.len() <= SHORT / 2 {
            return None;
        }
        let mut slots = vec![(0, 0); (options.len() * 2).next_power_of_two()].into_boxed_slice();
        let mask = slots.len() - 1;
        for (place, option) in (1..=len).zip(options) {
            let h = hash(option);
            let mut at = slot(h, mask);
            while slots.get(at).is_some_and(|slot| slot.1 != 0) {
                at = (at + 1) & mask;
            }
            if let Some(slot) = slots.get_mut(at) {
                *slot = (h, place);
            }
        }
        Some(Table { slots })
    }

    /// Whether the string `text` is one of `options`: hashed and compared where it stands, as
    /// `holds` would a value that holds it.
    pub(crate) fn holds_text(&self, options: &[Value], text: &str) -> bool {
        let h = bytes(5, text.as_bytes());
        let mask = self.slots.len() - 1;
        let mut at = slot(h, mask);
        while let Some((slot_hash, place)) = self.slots.get(at).filter(|slot| slot.1 != 0) {
            let option = options.get(usize::try_from(*place).unwrap_or_default().wrapping_sub(1));
            let same = |option: &Value| option.as_str().is_some_and(|known| same_text(known, text));
            if *slot_hash == h && option.is_some_and(same) {
                return true;
            }
            at = (at + 1) & mask;
        }
        false
    }

    /// Whether `value` is one of `options` (those the table was made of).
    pub(crate) fn holds(&self, options: &[Value], value: &Value) -> bool {
        let h = hash(value);
        let mask = self.slots.len() - 1;
        let mut at = slot(h, mask);
        while let Some((slot_hash, place)) = self.slots.get(at).filter(|slot| slot.1 != 0) {
            let option = options.get(usize::try_from(*place).unwrap_or_default().wrapping_sub(1));
            if *slot_hash == h && option.is_some_and(|option| json_eq(option, value)) {
                return true;
            }
            at = (at + 1) & mask;
        }
        false
    }
}

/// Names looked up by their hash, open addressed: `properties` past a few, where walking them
/// beside the data's fields costs more than one lookup a field.
pub(crate) struct Names {
    /// Each slot a name's place among the properties plus one; none for an empty slot.
    slots: Box<[u32]>,
}

impl Names {
    /// Past this many properties a field is looked up by hash.
    pub(crate) const PAST: usize = 12;

    /// The table of `names`; none for a few.
    pub(crate) fn of(names: &[Property]) -> Option<Self> {
        if names.len() <= Self::PAST {
            return None;
        }
        let len = u32::try_from(names.len()).ok()?;
        let mut slots = vec![0; (names.len() * 2).next_power_of_two()].into_boxed_slice();
        let mask = slots.len() - 1;
        for (place, property) in (1..=len).zip(names) {
            let mut at = slot(bytes(9, property.name.as_bytes()), mask);
            while slots.get(at).is_some_and(|slot| *slot != 0) {
                at = (at + 1) & mask;
            }
            if let Some(slot) = slots.get_mut(at) {
                *slot = place;
            }
        }
        Some(Names { slots })
    }

    /// The place of `name` among `names` (those the table was made of).
    pub(crate) fn find(&self, names: &[Property], name: &str) -> Option<usize> {
        let mask = self.slots.len() - 1;
        let mut at = slot(bytes(9, name.as_bytes()), mask);
        while let Some(place) = self.slots.get(at).filter(|slot| **slot != 0) {
            let place = usize::try_from(*place).unwrap_or_default().wrapping_sub(1);
            let known = names.get(place);
            if known.is_some_and(|known| *known.name == *name) {
                return Some(place);
            }
            at = (at + 1) & mask;
        }
        None
    }
}

/// The strings a union of names holds: its list, and the table they are looked up in where
/// there are many.
pub(crate) struct Listed {
    pub(crate) options: Vec<Value>,
    pub(crate) table: Option<Table>,
}

impl Listed {
    /// Whether `text` is one of the strings.
    pub(crate) fn holds(&self, text: &str) -> bool {
        match &self.table {
            Some(table) => table.holds_text(&self.options, text),
            None => (self.options.iter())
                .any(|option| option.as_str().is_some_and(|known| known == text)),
        }
    }
}

#[cfg(test)]
#[path = "hash_tests.rs"]
mod tests;
//! Where a `$ref` can land in one document: each resource by its URI (`$id`, or `id` in draft 4,
//! resolved against the one around it), each anchor (`$anchor`, `$dynamicAnchor`, or before
//! 2019-09 an id that is only a fragment), and then a JSON pointer inside. Only subschemas are
//! walked: an `$id` inside data (`enum`, `default`) or an unknown keyword names nothing.

use std::collections::HashMap;

use serde_json::Value;

use crate::draft::Draft;
use crate::uri::{self, BASE};

/// A document's resources and anchors.
pub(crate) struct Index<'j> {
    resources: HashMap<String, &'j Value>,
    anchors: HashMap<String, &'j Value>,
    /// How many resources give each `$dynamicAnchor` (2020-12), and how many say
    /// `$recursiveAnchor: true` (2019-09): with one, a dynamic reference lands where a plain one
    /// does.
    pub(crate) dynamic: HashMap<String, usize>,
    pub(crate) recursive: usize,
}

impl<'j> Index<'j> {
    /// The index of `root` and of the other `documents` it may refer to, each by its URI.
    pub(crate) fn build(root: &'j Value, documents: &'j [(String, Value)], draft: Draft) -> Self {
        let mut index = Index {
            resources: HashMap::new(),
            anchors: HashMap::new(),
            dynamic: HashMap::new(),
            recursive: 0,
        };
        for (uri, document) in documents {
            let named = uri::split(uri).0;
            index.resources.insert(named.to_string(), document);
            let own = match document.get("$schema") {
                Some(_) => Draft::of(document),
                None => draft,
            };
            index.walk(document, named, own);
        }
        index.resources.insert(BASE.to_string(), root);
        index.walk(root, BASE, draft);
        index
    }

    fn walk(&mut self, schema: &'j Value, base: &str, draft: Draft) {
        let Value::Object(rules) = schema else {
            return;
        };
        // What names a resource or an anchor, read in one pass over the fields.
        let (mut referred, mut id, mut anchor, mut dynamic, mut recursive) =
            (false, None, None, None, false);
        for (key, value) in rules {
            match key.as_str() {
                "$ref" => referred = true,
                "$id" if draft != Draft::Four => id = value.as_str(),
                "id" if draft == Draft::Four => id = value.as_str(),
                "$anchor" if draft >= Draft::Nineteen => anchor = value.as_str(),
                "$dynamicAnchor" if draft == Draft::Twenty => dynamic = value.as_str(),
                "$recursiveAnchor" if draft == Draft::Nineteen => {
                    recursive = *value == Value::Bool(true);
                }
                _ => {}
            }
        }
        let id = id.filter(|_| !(draft.ref_alone() && referred));
        // A new base only where an id names a resource: no copy of the base for each schema.
        let mut named = None;
        if let Some(id) = id {
            let resolved = uri::resolve(base, id);
            let (resource, fragment) = uri::split(&resolved);
            match (fragment.is_empty(), draft >= Draft::Nineteen) {
                (true, _) => {
                    self.resources.insert(resource.to_string(), schema);
                    named = Some(resource.to_string());
                }
                // Before 2019-09 an id that is only a fragment is an anchor.
                (false, false) if !fragment.starts_with('/') => {
                    self.anchors.insert(resolved.clone(), schema);
                }
                (false, true | false) => {}
            }
        }
        let here = named.as_deref().unwrap_or(base);
        if let Some(name) = anchor {
            self.anchors.insert(format!("{here}#{name}"), schema);
        }
        if let Some(name) = dynamic {
            self.anchors.insert(format!("{here}#{name}"), schema);
            *self.dynamic.entry(name.to_string()).or_default() += 1;
        }
        if recursive {
            self.recursive += 1;
        }
        for (key, value) in rules {
            match (key.as_str(), value) {
                // Keywords whose value is a list of schemas.
                ("allOf" | "anyOf" | "oneOf" | "prefixItems" | "items", Value::Array(items)) => {
                    items.iter().for_each(|item| self.walk(item, here, draft));
                }
                // Keywords whose value maps names to schemas.
                (
                    "properties" | "patternProperties" | "$defs" | "definitions"
                    | "dependentSchemas" | "dependencies",
                    Value::Object(named),
                ) => named.values().for_each(|item| self.walk(item, here, draft)),
                // Keywords whose value is a schema.
                (
                    "additionalProperties"
                    | "additionalItems"
                    | "items"
                    | "contains"
                    | "propertyNames"
                    | "not"
                    | "if"
                    | "then"
                    | "else"
                    | "unevaluatedProperties"
                    | "unevaluatedItems"
                    | "contentSchema"
                    | "$recursiveRef",
                    _,
                ) => self.walk(value, here, draft),
                _ => {}
            }
        }
    }

    /// Whether the metaschema `root` names, where it is one of the documents, takes the
    /// validation vocabulary: one that lists its `$vocabulary` without it asks for none of
    /// `type`, `minimum`, `required` and the like. The documents are looked in by their URIs;
    /// only a metaschema outside json-schema.org that none of them is (one a schema holds inside
    /// it) needs the documents walked.
    pub(crate) fn validates(
        root: &'j Value,
        documents: &'j [(String, Value)],
        draft: Draft,
    ) -> bool {
        let named = root.get("$schema").and_then(Value::as_str).unwrap_or("");
        if named.is_empty() {
            return true;
        }
        let wanted = uri::split(named).0;
        let given = (documents.iter()).find(|(uri, _)| uri::split(uri).0 == wanted);
        let meta = match given {
            Some((_, document)) => Some(document),
            None if named.contains("json-schema.org") => None,
            None => Index::build(root, documents, draft)
                .resources
                .get(wanted)
                .copied(),
        };
        let listed = meta
            .and_then(|meta| meta.get("$vocabulary"))
            .and_then(Value::as_object);
        listed.is_none_or(|listed| listed.keys().any(|key| key.ends_with("/vocab/validation")))
    }

    /// What the absolute reference `target` lands on, with the base it is read with.
    pub(crate) fn find(&self, target: &str) -> Option<(&'j Value, String)> {
        let (resource, fragment) = uri::split(target);
        if !fragment.is_empty() && !fragment.starts_with('/') {
            return Some((*self.anchors.get(target)?, resource.to_string()));
        }
        let mut here = *self.resources.get(resource)?;
        for part in fragment.split('/').skip(1) {
            let part = decode(part)?;
            here = match here {
                Value::Object(map) => map.get(&part)?,
                Value::Array(list) => list.get(part.parse::<usize>().ok()?)?,
                Value::Null | Value::Bool(_) | Value::Number(_) | Value::String(_) => return None,
            };
        }
        Some((here, resource.to_string()))
    }
}

/// A pointer's segment as a name: `%XX` decoded, then `~1` and `~0`.
fn decode(part: &str) -> Option<String> {
    let mut bytes = Vec::with_capacity(part.len());
    let mut rest = part.bytes();
    while let Some(byte) = rest.next() {
        match byte {
            b'%' => {
                let high = char::from(rest.next()?).to_digit(16)?;
                let low = char::from(rest.next()?).to_digit(16)?;
                bytes.push(u8::try_from(high * 16 + low).ok()?);
            }
            other => bytes.push(other),
        }
    }
    let text = String::from_utf8(bytes).ok()?;
    Some(text.replace("~1", "/").replace("~0", "~"))
}

#[cfg(test)]
#[path = "index_tests.rs"]
mod tests;
//! Data checked against a JSON Schema given at run time, tuned for what a language model writes
//! (a tool call's arguments, a structured answer): drafts 4, 6, 7, 2019-09 and 2020-12, read by
//! the document's `$schema` (`draft.rs`), compiled once (`compile.rs`, its references through
//! `index.rs` and `uri.rs`) and walked for each check (`validate.rs`), valid data with no
//! allocation. Formats are checked, not only noted (`format.rs`), and a pattern by its own
//! matcher (`pattern.rs`). Equality is JSON's, numbers compare exactly (`number.rs`, `hash.rs`).
//! What a schema asks that is not checked here is named by [`Schema::unchecked`], never dropped
//! unsaid.
//!
//! The README follows, its example run as a test.
#![doc = include_str!("../README.md")]
#![forbid(unsafe_code)]

/// The examples of `docs/`, run as tests so the pages cannot drift from the API.
#[cfg(doctest)]
#[doc = include_str!("../docs/agents.md")]
#[doc = include_str!("../docs/api.md")]
struct Docs;

mod compile;
mod cut;
mod draft;
mod fit;
mod format;
mod hash;
mod index;
mod mend;
mod node;
mod number;
mod pattern;
mod report;
mod text;
mod uri;
mod validate;

use std::sync::OnceLock;

use serde_json::Value;

pub use cut::whole;
pub use fit::{Fitted, Provider, fit};
use node::Node;
use pattern::Pattern;
use report::{At, Report};
use validate::Walk;

/// A JSON Schema compiled: an object, or `true` or `false`, read once and ready to check data
/// against. It keeps nothing of the document it was read from, which stays the caller's.
pub struct Schema {
    /// The schema compiled, its root the first node.
    nodes: Vec<Node>,
    /// Its patterns: each source, and its matcher where it is checked here.
    patterns: Vec<(Box<str>, Option<Pattern>)>,
    /// What it asks that is not checked here.
    notes: Vec<&'static str>,
    /// Draft 4's integers.
    strict: bool,
    /// Whether a data object's fields come in the order of their names (`sorted_maps`).
    sorted: bool,
}

impl Schema {
    /// `json` compiled, its draft read from `$schema` (2020-12 when it names none). The
    /// document is read where it is, and not copied: a schema that comes with a request is
    /// compiled from the request. It never fails: what it asks that is not checked here is
    /// named by [`Schema::unchecked`].
    pub fn new(json: &Value) -> Self {
        Self::with_documents(json, &[])
    }

    /// A schema whose `$ref`s may land in other documents, each given with its URI
    /// (`https://example.com/defs.json`): no network is ever reached.
    pub fn with_documents(json: &Value, documents: &[(String, Value)]) -> Self {
        let compiled = compile::compile(json, documents);
        let mut notes = compiled.notes;
        let patterns: Vec<(Box<str>, Option<Pattern>)> = (compiled.patterns.into_iter())
            .map(|source| {
                let matcher = Pattern::new(&source).ok();
                (source, matcher)
            })
            .collect();
        if patterns.iter().any(|(_, matcher)| matcher.is_none()) {
            notes.push("pattern");
        }
        Self {
            nodes: compiled.nodes,
            patterns,
            notes,
            strict: compiled.draft.strict_integers(),
            sorted: sorted_maps(),
        }
    }

    fn walk(&self) -> Walk<'_> {
        Walk {
            nodes: &self.nodes,
            patterns: &self.patterns,
            strict: self.strict,
            sorted: self.sorted,
        }
    }

    /// Whether `data` matches: the quick check, which stops at the first failure and says nothing.
    pub fn matches(&self, data: &Value) -> bool {
        // The root is walked by the way chosen for its shape, as every node is, called here
        // with no step between.
        let walk = self.walk();
        match self.nodes.first() {
            Some(Node::Rules(rules)) => (rules.way.0)(&walk, 0, rules, data, 0),
            Some(Node::Any | Node::Never | Node::Types(..)) | None => walk.holds(0, data, 0),
        }
    }

    /// Every way `data` does not match, the first twenty, its places written from `data`
    /// (`data.legs[0] is missing "from"`); none when it matches.
    pub fn mismatches(&self, data: &Value) -> Vec<String> {
        // Valid data is the common case: the quick walk says so, and only a failure is walked
        // again for every message.
        if self.matches(data) {
            return vec![];
        }
        let mut out = vec![];
        (self.walk()).node(0, data, &At::Root, Report::said(&mut out), 0);
        out
    }

    /// `data` read as the model meant it, where the schema leaves no doubt: a number, a boolean
    /// or null written as a string, an object or an array sent as a string of JSON, each where
    /// the schema asks for the one and not for a string. Mended in place, each change said with
    /// where (`data.limit: "30" read as 30`); check it after.
    pub fn mend(&self, data: &mut Value) -> Vec<String> {
        let mut said = vec![];
        mend::mend(&self.nodes, 0, data, "data", &mut said);
        said
    }

    /// Whether a call still being written can still come to match: `written` is the text so
    /// far, and the answer is false only where no ending mends it (a field the schema refuses,
    /// a value written whole that is not what its field asks, a string no option begins with).
    /// A stream is stopped at the first false; what only the whole value tells (a union, a
    /// field still to come) is left to `matches`.
    pub fn may_match(&self, written: &str) -> bool {
        let Some(cut) = cut::cut(written) else {
            // Not yet the start of a value (a word half written), or never one.
            return !written.contains(['{', '[']);
        };
        match (cut.whole, &cut.value, cut.path) {
            // A number at the root may go on.
            (true, Value::Number(_), _) => true,
            (true, value, _) => self.matches(value),
            (false, value, Some(path)) => self.walk().may_hold(0, value, &path, cut.text, 0),
            (false, _, None) => true,
        }
    }

    /// What the schema asks that is not checked here, each named once.
    pub fn unchecked(&self) -> Vec<&'static str> {
        self.notes.clone()
    }
}

/// Whether a data object's fields come in the order of their names: so with serde_json's own
/// map, and not where a crate of the program turns its `preserve_order` feature on. A map is
/// asked once, as a schema compiles: no program has both, and a check allocates nothing.
fn sorted_maps() -> bool {
    static SORTED: OnceLock<bool> = OnceLock::new();
    *SORTED.get_or_init(|| {
        let mut map = serde_json::Map::new();
        map.insert("b".to_string(), Value::Null);
        map.insert("a".to_string(), Value::Null);
        map.keys().next().is_some_and(|first| first == "a")
    })
}

#[cfg(test)]
#[path = "lib_tests.rs"]
mod tests;
//! What a model wrote read as it meant it, where the schema leaves no doubt: a number, a
//! boolean or null written as a string, and an object or an array sent as a string of JSON
//! (a call's arguments often are), where the schema asks for the one and not for a string. Each
//! is made what it was meant to be, and said, before the data is checked; nothing is guessed
//! where a string is allowed, and nothing inside a union.

use serde_json::Value;

use crate::node::{ARRAY, BOOLEAN, INTEGER, Id, NULL, NUMBER, Node, OBJECT, STRING, kind_of};
use crate::report::short;

/// How many `$ref`s that are only a `$ref` are followed to a node.
const CHAIN: usize = 8;

/// `value`, held to node `id`, mended in place; each change said in `said`, with where.
pub(crate) fn mend(nodes: &[Node], id: Id, value: &mut Value, at: &str, said: &mut Vec<String>) {
    let mut id = id;
    let rules = 'found: {
        for _ in 0..CHAIN {
            match nodes.get(id) {
                Some(Node::Types(types, _)) => return reread(*types, value, at, said),
                Some(Node::Rules(rules)) => match rules.alias {
                    Some(target) => id = target,
                    None => break 'found rules,
                },
                Some(Node::Any | Node::Never) | None => return,
            }
        }
        return;
    };
    if let Some(types) = rules.types {
        reread(types, value, at, said);
    }
    match value {
        Value::Object(fields) => {
            let properties = rules
                .object
                .iter()
                .flat_map(|objects| objects.properties.iter());
            for property in properties {
                if let Some(inner) = fields.get_mut(&*property.name) {
                    mend(
                        nodes,
                        property.id,
                        inner,
                        &format!("{at}.{}", property.name),
                        said,
                    );
                }
            }
        }
        Value::Array(items) => {
            let Some(arrays) = &rules.array else { return };
            for (place, item) in items.iter_mut().enumerate() {
                if let Some(id) = arrays.prefix.get(place).copied().or(arrays.rest) {
                    mend(nodes, id, item, &format!("{at}[{place}]"), said);
                }
            }
        }
        Value::Null | Value::Bool(_) | Value::Number(_) | Value::String(_) => {}
    }
}

/// A string where none of `types` is a string, read as the value it writes, where that is one
/// of them.
fn reread(types: u8, value: &mut Value, at: &str, said: &mut Vec<String>) {
    let Value::String(text) = &*value else { return };
    if types & STRING != 0 {
        return;
    }
    let Ok(meant) = serde_json::from_str::<Value>(text.trim()) else {
        return;
    };
    // The kind it writes, an integer told from a number as the drafts after 4 tell it.
    let wanted = types & (INTEGER | NUMBER | BOOLEAN | NULL | OBJECT | ARRAY);
    if kind_of(&meant, false) & wanted == 0 {
        return;
    }
    said.push(format!("{at}: {} read as {}", short(value), short(&meant)));
    *value = meant;
}

#[cfg(test)]
#[path = "mend_tests.rs"]
mod tests;
//! The compiled schema's nodes: what each schema object asks, in the shape a walk reads with no
//! keyword looked up (`compile.rs` builds them, `validate.rs` walks them).

use serde_json::{Number, Value};

use crate::hash::Table;
use crate::number;

/// A node's place in the compiled schema.
pub(crate) type Id = usize;

/// Field names, as `required` and `dependentRequired` list them.
pub(crate) type Names = Box<[Box<str>]>;

/// A schema: `true` (or anything that is not an object), `false`, an object that asks only for
/// types, or an object's keywords.
pub(crate) enum Node {
    Any,
    Never,
    /// An object whose one keyword is `type` (annotations aside): its types' bits, and their
    /// names as written. Most leaves of an agent's schema are one (`{"type": "string",
    /// "description": "…"}`): no rules are made for it, and the walk checks it where it stands.
    Types(u8, TypeList),
    Rules(Box<Rules>),
}

/// What one schema object asks. Each keyword it lacks is empty here, and costs nothing.
#[derive(Default)]
pub(crate) struct Rules {
    /// Which groups of keywords this node has (`HAS_*`): a walk skips the rest unread.
    pub(crate) has: u8,
    pub(crate) reference: Option<Id>,
    /// `type` as `kind_of`'s bits; `None` with no `type`.
    pub(crate) types: Option<u8>,
    /// `type`'s names, as a message says them.
    pub(crate) type_names: TypeNames,
    /// `enum` as written: its options, and the whole for a message; with many options, the table
    /// a value is looked up in.
    pub(crate) options: Option<Value>,
    pub(crate) table: Option<Table>,
    /// The kinds among `enum`'s options: a value of no such kind is none of them, unread.
    pub(crate) option_kinds: u8,
    pub(crate) constant: Option<Value>,
    pub(crate) all_of: Box<[Id]>,
    pub(crate) any_of: Box<[Id]>,
    pub(crate) one_of: Box<[Id]>,
    pub(crate) not: Option<Id>,
    /// `if`, with `then` and `else`.
    pub(crate) condition: Option<(Id, Option<Id>, Option<Id>)>,
    /// The number bounds in the order they are said, and `multipleOf`.
    pub(crate) limits: Box<[(Number, number::Sign)]>,
    pub(crate) multiple: Option<number::Divisor>,
    pub(crate) min_length: Option<u64>,
    pub(crate) max_length: Option<u64>,
    /// `pattern`: its place among the schema's patterns.
    pub(crate) pattern: Option<usize>,
    /// `format`, where it is one this check knows: its name, for a message, and its check.
    pub(crate) format: Option<(Box<str>, crate::format::Check)>,
    pub(crate) array: Option<Box<Arrays>>,
    pub(crate) object: Option<Box<Objects>>,
    /// `unevaluatedProperties` and `unevaluatedItems`: what nothing else here looked at is held to.
    pub(crate) unevaluated_fields: Option<Id>,
    pub(crate) unevaluated_items: Option<Id>,
    /// The tags of `anyOf` and `oneOf`, where a field settles their branches.
    pub(crate) any_tag: Option<Box<crate::compile::tags::Tag>>,
    pub(crate) one_tag: Option<Box<crate::compile::tags::Tag>>,
    /// The types, where they are all the schema asks (`{"type": "string"}`, most leaves): the
    /// walk checks such a value where it stands, with no call.
    pub(crate) only_types: Option<u8>,
    /// What the node asks, where it is a leaf the walk settles where it stands (`Leaf`).
    pub(crate) leaf: Leaf,
    /// The lane the quick walk takes through the node (`Lane`).
    pub(crate) lane: Lane,
    /// The strings a union of names holds, where the node is one (`compile/unions.rs`).
    pub(crate) listed: Option<Box<crate::hash::Listed>>,
    /// For each branch of the node's one union, the kinds of value it can hold at all (its
    /// types, its `enum`'s, its `const`'s): a branch that cannot hold the value's is not walked
    /// (`compile/unions.rs`).
    pub(crate) kinds: Box<[u8]>,
    /// The way a quick walk takes through the node (`validate/lanes.rs`), chosen last.
    pub(crate) way: Quick,
    /// The node this one only refers to, where a `$ref` is all it asks.
    pub(crate) alias: Option<Id>,
    /// An array that asks only its type, its count and its items' types: the quick walk reads
    /// it in one loop (`compile/kinds.rs`).
    pub(crate) plain_array: Option<PlainArray>,
    /// Whether what the node applies to every value it allows takes every field, or every
    /// item: `unevaluated*` then finds nothing left (`compile/evaluated.rs`).
    pub(crate) every_field_seen: bool,
    pub(crate) every_item_seen: bool,
}

/// The names of JSON Schema's types, in the order of their codes in `TypeList`.
const TYPE_NAMES: [&str; 7] = [
    "null", "boolean", "integer", "number", "string", "array", "object",
];

/// Names of types as `type` writes them, packed in a word: three bits a name, in the order
/// written, so a message says them as the schema did and keeping them allocates nothing.
#[derive(Clone, Copy, Default)]
pub(crate) struct TypeList {
    codes: u32,
    len: u8,
}

impl TypeList {
    /// `names` packed; none where one is not a type's name, or past ten names.
    pub(crate) fn of<'n>(names: impl Iterator<Item = &'n str>) -> Option<Self> {
        let mut list = TypeList::default();
        for name in names {
            let code = TYPE_NAMES.iter().position(|known| *known == name)?;
            let code = u32::try_from(code).ok().filter(|_| list.len < 10)?;
            list.codes |= code << (3 * u32::from(list.len));
            list.len += 1;
        }
        Some(list)
    }

    /// The names, in the order written.
    pub(crate) fn names(self) -> Vec<&'static str> {
        (0..u32::from(self.len))
            .filter_map(|at| {
                let code = usize::try_from((self.codes >> (3 * at)) & 0b111).ok()?;
                TYPE_NAMES.get(code).copied()
            })
            .collect()
    }
}

/// `type`'s names, for a message: packed where they all name types, else as written.
pub(crate) enum TypeNames {
    Packed(TypeList),
    Written(Names),
}

impl Default for TypeNames {
    fn default() -> Self {
        TypeNames::Packed(TypeList::default())
    }
}

impl TypeNames {
    /// `names` as `type` lists them.
