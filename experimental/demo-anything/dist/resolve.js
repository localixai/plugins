// src/resolve.ts
var parent = "";
var initialize = (data) => {
  parent = data.parent;
};
var resolve = (specifier, context, next) => /^playwright(?:\/|$)/.test(specifier) && parent ? next(specifier, { ...context, parentURL: parent }) : next(specifier, context);
export {
  initialize,
  resolve
};
