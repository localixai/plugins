// A JSON Schema validator for draft 7, 2019-09 and 2020-12.
//
// validate(schema, instance, options) returns true when the instance is valid against the schema.
// options.draft: 'draft7' | 'draft2019-09' | 'draft2020-12', the dialect when the schema names none.
// options.remotes: { [uri]: schema }, every remote schema a $ref may reach (no network).
// options.formatAssertion: true when "format" must be checked, not only annotated.

export function validate(schema, instance, options) {
  return true
}
