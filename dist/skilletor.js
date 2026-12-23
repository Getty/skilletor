// @bun
var __create = Object.create;
var __getProtoOf = Object.getPrototypeOf;
var __defProp = Object.defineProperty;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
function __accessProp(key) {
  return this[key];
}
var __toESMCache_node;
var __toESMCache_esm;
var __toESM = (mod, isNodeMode, target) => {
  var canCache = mod != null && typeof mod === "object";
  if (canCache) {
    var cache = isNodeMode ? __toESMCache_node ??= new WeakMap : __toESMCache_esm ??= new WeakMap;
    var cached = cache.get(mod);
    if (cached)
      return cached;
  }
  target = mod != null ? __create(__getProtoOf(mod)) : {};
  const to = isNodeMode || !mod || !mod.__esModule || !__hasOwnProp.call(mod, "default") ? __defProp(target, "default", { value: mod, enumerable: true }) : target;
  if (mod && typeof mod === "object" || typeof mod === "function") {
    for (let key of __getOwnPropNames(mod))
      if (!__hasOwnProp.call(to, key))
        __defProp(to, key, {
          get: __accessProp.bind(mod, key),
          enumerable: true
        });
  }
  if (canCache)
    cache.set(mod, to);
  return to;
};
var __commonJS = (cb, mod) => () => (mod || cb((mod = { exports: {} }).exports, mod), mod.exports);
var __require = import.meta.require;

// node_modules/nunjucks/src/lib.js
var require_lib = __commonJS(function(exports, module) {
  var ArrayProto = Array.prototype;
  var ObjProto = Object.prototype;
  var escapeMap = {
    "&": "&amp;",
    '"': "&quot;",
    "'": "&#39;",
    "<": "&lt;",
    ">": "&gt;",
    "\\": "&#92;"
  };
  var escapeRegex = /[&"'<>\\]/g;
  var _exports = module.exports = {};
  function hasOwnProp(obj, k) {
    return ObjProto.hasOwnProperty.call(obj, k);
  }
  _exports.hasOwnProp = hasOwnProp;
  function lookupEscape(ch) {
    return escapeMap[ch];
  }
  function _prettifyError(path, withInternals, err) {
    if (!err.Update) {
      err = new _exports.TemplateError(err);
    }
    err.Update(path);
    if (!withInternals) {
      var old = err;
      err = new Error(old.message);
      err.name = old.name;
    }
    return err;
  }
  _exports._prettifyError = _prettifyError;
  function TemplateError(message, lineno, colno) {
    var err;
    var cause;
    if (message instanceof Error) {
      cause = message;
      message = cause.name + ": " + cause.message;
    }
    if (Object.setPrototypeOf) {
      err = new Error(message);
      Object.setPrototypeOf(err, TemplateError.prototype);
    } else {
      err = this;
      Object.defineProperty(err, "message", {
        enumerable: false,
        writable: true,
        value: message
      });
    }
    Object.defineProperty(err, "name", {
      value: "Template render error"
    });
    if (Error.captureStackTrace) {
      Error.captureStackTrace(err, this.constructor);
    }
    var getStack;
    if (cause) {
      var stackDescriptor = Object.getOwnPropertyDescriptor(cause, "stack");
      getStack = stackDescriptor && (stackDescriptor.get || function() {
        return stackDescriptor.value;
      });
      if (!getStack) {
        getStack = function getStack() {
          return cause.stack;
        };
      }
    } else {
      var stack = new Error(message).stack;
      getStack = function getStack() {
        return stack;
      };
    }
    Object.defineProperty(err, "stack", {
      get: function get() {
        return getStack.call(err);
      }
    });
    Object.defineProperty(err, "cause", {
      value: cause
    });
    err.lineno = lineno;
    err.colno = colno;
    err.firstUpdate = true;
    err.Update = function Update(path) {
      var msg = "(" + (path || "unknown path") + ")";
      if (this.firstUpdate) {
        if (this.lineno && this.colno) {
          msg += " [Line " + this.lineno + ", Column " + this.colno + "]";
        } else if (this.lineno) {
          msg += " [Line " + this.lineno + "]";
        }
      }
      msg += `
 `;
      if (this.firstUpdate) {
        msg += " ";
      }
      this.message = msg + (this.message || "");
      this.firstUpdate = false;
      return this;
    };
    return err;
  }
  if (Object.setPrototypeOf) {
    Object.setPrototypeOf(TemplateError.prototype, Error.prototype);
  } else {
    TemplateError.prototype = Object.create(Error.prototype, {
      constructor: {
        value: TemplateError
      }
    });
  }
  _exports.TemplateError = TemplateError;
  function escape(val) {
    return val.replace(escapeRegex, lookupEscape);
  }
  _exports.escape = escape;
  function isFunction(obj) {
    return ObjProto.toString.call(obj) === "[object Function]";
  }
  _exports.isFunction = isFunction;
  function isArray(obj) {
    return ObjProto.toString.call(obj) === "[object Array]";
  }
  _exports.isArray = isArray;
  function isString(obj) {
    return ObjProto.toString.call(obj) === "[object String]";
  }
  _exports.isString = isString;
  function isObject(obj) {
    return ObjProto.toString.call(obj) === "[object Object]";
  }
  _exports.isObject = isObject;
  function _prepareAttributeParts(attr) {
    if (!attr) {
      return [];
    }
    if (typeof attr === "string") {
      return attr.split(".");
    }
    return [attr];
  }
  function getAttrGetter(attribute) {
    var parts = _prepareAttributeParts(attribute);
    return function attrGetter(item) {
      var _item = item;
      for (var i = 0;i < parts.length; i++) {
        var part = parts[i];
        if (hasOwnProp(_item, part)) {
          _item = _item[part];
        } else {
          return;
        }
      }
      return _item;
    };
  }
  _exports.getAttrGetter = getAttrGetter;
  function groupBy(obj, val, throwOnUndefined) {
    var result = {};
    var iterator = isFunction(val) ? val : getAttrGetter(val);
    for (var i = 0;i < obj.length; i++) {
      var value = obj[i];
      var key = iterator(value, i);
      if (key === undefined && throwOnUndefined === true) {
        throw new TypeError('groupby: attribute "' + val + '" resolved to undefined');
      }
      (result[key] || (result[key] = [])).push(value);
    }
    return result;
  }
  _exports.groupBy = groupBy;
  function toArray(obj) {
    return Array.prototype.slice.call(obj);
  }
  _exports.toArray = toArray;
  function without(array) {
    var result = [];
    if (!array) {
      return result;
    }
    var length = array.length;
    var contains = toArray(arguments).slice(1);
    var index = -1;
    while (++index < length) {
      if (indexOf(contains, array[index]) === -1) {
        result.push(array[index]);
      }
    }
    return result;
  }
  _exports.without = without;
  function repeat(char_, n) {
    var str = "";
    for (var i = 0;i < n; i++) {
      str += char_;
    }
    return str;
  }
  _exports.repeat = repeat;
  function each(obj, func, context) {
    if (obj == null) {
      return;
    }
    if (ArrayProto.forEach && obj.forEach === ArrayProto.forEach) {
      obj.forEach(func, context);
    } else if (obj.length === +obj.length) {
      for (var i = 0, l = obj.length;i < l; i++) {
        func.call(context, obj[i], i, obj);
      }
    }
  }
  _exports.each = each;
  function map(obj, func) {
    var results = [];
    if (obj == null) {
      return results;
    }
    if (ArrayProto.map && obj.map === ArrayProto.map) {
      return obj.map(func);
    }
    for (var i = 0;i < obj.length; i++) {
      results[results.length] = func(obj[i], i);
    }
    if (obj.length === +obj.length) {
      results.length = obj.length;
    }
    return results;
  }
  _exports.map = map;
  function asyncIter(arr, iter, cb) {
    var i = -1;
    function next() {
      i++;
      if (i < arr.length) {
        iter(arr[i], i, next, cb);
      } else {
        cb();
      }
    }
    next();
  }
  _exports.asyncIter = asyncIter;
  function asyncFor(obj, iter, cb) {
    var keys = keys_(obj || {});
    var len = keys.length;
    var i = -1;
    function next() {
      i++;
      var k = keys[i];
      if (i < len) {
        iter(k, obj[k], i, len, next);
      } else {
        cb();
      }
    }
    next();
  }
  _exports.asyncFor = asyncFor;
  function indexOf(arr, searchElement, fromIndex) {
    return Array.prototype.indexOf.call(arr || [], searchElement, fromIndex);
  }
  _exports.indexOf = indexOf;
  function keys_(obj) {
    var arr = [];
    for (var k in obj) {
      if (hasOwnProp(obj, k)) {
        arr.push(k);
      }
    }
    return arr;
  }
  _exports.keys = keys_;
  function _entries(obj) {
    return keys_(obj).map(function(k) {
      return [k, obj[k]];
    });
  }
  _exports._entries = _entries;
  function _values(obj) {
    return keys_(obj).map(function(k) {
      return obj[k];
    });
  }
  _exports._values = _values;
  function extend(obj1, obj2) {
    obj1 = obj1 || {};
    keys_(obj2).forEach(function(k) {
      obj1[k] = obj2[k];
    });
    return obj1;
  }
  _exports._assign = _exports.extend = extend;
  function inOperator(key, val) {
    if (isArray(val) || isString(val)) {
      return val.indexOf(key) !== -1;
    } else if (isObject(val)) {
      return key in val;
    }
    throw new Error('Cannot use "in" operator to search for "' + key + '" in unexpected types.');
  }
  _exports.inOperator = inOperator;
});

// node_modules/asap/raw.js
var require_raw = __commonJS(function(exports, module) {
  var domain;
  var hasSetImmediate = typeof setImmediate === "function";
  module.exports = rawAsap;
  function rawAsap(task) {
    if (!queue.length) {
      requestFlush();
      flushing = true;
    }
    queue[queue.length] = task;
  }
  var queue = [];
  var flushing = false;
  var index = 0;
  var capacity = 1024;
  function flush() {
    while (index < queue.length) {
      var currentIndex = index;
      index = index + 1;
      queue[currentIndex].call();
      if (index > capacity) {
        for (var scan = 0, newLength = queue.length - index;scan < newLength; scan++) {
          queue[scan] = queue[scan + index];
        }
        queue.length -= index;
        index = 0;
      }
    }
    queue.length = 0;
    index = 0;
    flushing = false;
  }
  rawAsap.requestFlush = requestFlush;
  function requestFlush() {
    var parentDomain = process.domain;
    if (parentDomain) {
      if (!domain) {
        domain = __require("domain");
      }
      domain.active = process.domain = null;
    }
    if (flushing && hasSetImmediate) {
      setImmediate(flush);
    } else {
      process.nextTick(flush);
    }
    if (parentDomain) {
      domain.active = process.domain = parentDomain;
    }
  }
});

// node_modules/asap/asap.js
var require_asap = __commonJS(function(exports, module) {
  var rawAsap = require_raw();
  var freeTasks = [];
  module.exports = asap;
  function asap(task) {
    var rawTask;
    if (freeTasks.length) {
      rawTask = freeTasks.pop();
    } else {
      rawTask = new RawTask;
    }
    rawTask.task = task;
    rawTask.domain = process.domain;
    rawAsap(rawTask);
  }
  function RawTask() {
    this.task = null;
    this.domain = null;
  }
  RawTask.prototype.call = function() {
    if (this.domain) {
      this.domain.enter();
    }
    var threw = true;
    try {
      this.task.call();
      threw = false;
      if (this.domain) {
        this.domain.exit();
      }
    } finally {
      if (threw) {
        rawAsap.requestFlush();
      }
      this.task = null;
      this.domain = null;
      freeTasks.push(this);
    }
  };
});

// node_modules/a-sync-waterfall/index.js
var require_a_sync_waterfall = __commonJS(function(exports, module) {
  (function(globals) {
    var executeSync = function() {
      var args = Array.prototype.slice.call(arguments);
      if (typeof args[0] === "function") {
        args[0].apply(null, args.splice(1));
      }
    };
    var executeAsync = function(fn) {
      if (typeof setImmediate === "function") {
        setImmediate(fn);
      } else if (typeof process !== "undefined" && process.nextTick) {
        process.nextTick(fn);
      } else {
        setTimeout(fn, 0);
      }
    };
    var makeIterator = function(tasks) {
      var makeCallback = function(index) {
        var fn = function() {
          if (tasks.length) {
            tasks[index].apply(null, arguments);
          }
          return fn.next();
        };
        fn.next = function() {
          return index < tasks.length - 1 ? makeCallback(index + 1) : null;
        };
        return fn;
      };
      return makeCallback(0);
    };
    var _isArray = Array.isArray || function(maybeArray) {
      return Object.prototype.toString.call(maybeArray) === "[object Array]";
    };
    var waterfall = function(tasks, callback, forceAsync) {
      var nextTick = forceAsync ? executeAsync : executeSync;
      callback = callback || function() {};
      if (!_isArray(tasks)) {
        var err = new Error("First argument to waterfall must be an array of functions");
        return callback(err);
      }
      if (!tasks.length) {
        return callback();
      }
      var wrapIterator = function(iterator) {
        return function(err) {
          if (err) {
            callback.apply(null, arguments);
            callback = function() {};
          } else {
            var args = Array.prototype.slice.call(arguments, 1);
            var next = iterator.next();
            if (next) {
              args.push(wrapIterator(next));
            } else {
              args.push(callback);
            }
            nextTick(function() {
              iterator.apply(null, args);
            });
          }
        };
      };
      wrapIterator(makeIterator(tasks))();
    };
    if (typeof define !== "undefined" && define.amd) {
      define([], function() {
        return waterfall;
      });
    } else if (typeof module !== "undefined" && module.exports) {
      module.exports = waterfall;
    } else {
      globals.waterfall = waterfall;
    }
  })(exports);
});

// node_modules/nunjucks/src/lexer.js
var require_lexer = __commonJS(function(exports, module) {
  var lib = require_lib();
  var whitespaceChars = ` 
	\r\xA0`;
  var delimChars = "()[]{}%*-+~/#,:|.<>=!";
  var intChars = "0123456789";
  var BLOCK_START = "{%";
  var BLOCK_END = "%}";
  var VARIABLE_START = "{{";
  var VARIABLE_END = "}}";
  var COMMENT_START = "{#";
  var COMMENT_END = "#}";
  var TOKEN_STRING = "string";
  var TOKEN_WHITESPACE = "whitespace";
  var TOKEN_DATA = "data";
  var TOKEN_BLOCK_START = "block-start";
  var TOKEN_BLOCK_END = "block-end";
  var TOKEN_VARIABLE_START = "variable-start";
  var TOKEN_VARIABLE_END = "variable-end";
  var TOKEN_COMMENT = "comment";
  var TOKEN_LEFT_PAREN = "left-paren";
  var TOKEN_RIGHT_PAREN = "right-paren";
  var TOKEN_LEFT_BRACKET = "left-bracket";
  var TOKEN_RIGHT_BRACKET = "right-bracket";
  var TOKEN_LEFT_CURLY = "left-curly";
  var TOKEN_RIGHT_CURLY = "right-curly";
  var TOKEN_OPERATOR = "operator";
  var TOKEN_COMMA = "comma";
  var TOKEN_COLON = "colon";
  var TOKEN_TILDE = "tilde";
  var TOKEN_PIPE = "pipe";
  var TOKEN_INT = "int";
  var TOKEN_FLOAT = "float";
  var TOKEN_BOOLEAN = "boolean";
  var TOKEN_NONE = "none";
  var TOKEN_SYMBOL = "symbol";
  var TOKEN_SPECIAL = "special";
  var TOKEN_REGEX = "regex";
  function token(type, value, lineno, colno) {
    return {
      type,
      value,
      lineno,
      colno
    };
  }
  var Tokenizer = /* @__PURE__ */ function() {
    function Tokenizer(str, opts) {
      this.str = str;
      this.index = 0;
      this.len = str.length;
      this.lineno = 0;
      this.colno = 0;
      this.in_code = false;
      opts = opts || {};
      var tags = opts.tags || {};
      this.tags = {
        BLOCK_START: tags.blockStart || BLOCK_START,
        BLOCK_END: tags.blockEnd || BLOCK_END,
        VARIABLE_START: tags.variableStart || VARIABLE_START,
        VARIABLE_END: tags.variableEnd || VARIABLE_END,
        COMMENT_START: tags.commentStart || COMMENT_START,
        COMMENT_END: tags.commentEnd || COMMENT_END
      };
      this.trimBlocks = !!opts.trimBlocks;
      this.lstripBlocks = !!opts.lstripBlocks;
    }
    var _proto = Tokenizer.prototype;
    _proto.nextToken = function nextToken() {
      var lineno = this.lineno;
      var colno = this.colno;
      var tok;
      if (this.in_code) {
        var cur = this.current();
        if (this.isFinished()) {
          return null;
        } else if (cur === '"' || cur === "'") {
          return token(TOKEN_STRING, this._parseString(cur), lineno, colno);
        } else if (tok = this._extract(whitespaceChars)) {
          return token(TOKEN_WHITESPACE, tok, lineno, colno);
        } else if ((tok = this._extractString(this.tags.BLOCK_END)) || (tok = this._extractString("-" + this.tags.BLOCK_END))) {
          this.in_code = false;
          if (this.trimBlocks) {
            cur = this.current();
            if (cur === `
`) {
              this.forward();
            } else if (cur === "\r") {
              this.forward();
              cur = this.current();
              if (cur === `
`) {
                this.forward();
              } else {
                this.back();
              }
            }
          }
          return token(TOKEN_BLOCK_END, tok, lineno, colno);
        } else if ((tok = this._extractString(this.tags.VARIABLE_END)) || (tok = this._extractString("-" + this.tags.VARIABLE_END))) {
          this.in_code = false;
          return token(TOKEN_VARIABLE_END, tok, lineno, colno);
        } else if (cur === "r" && this.str.charAt(this.index + 1) === "/") {
          this.forwardN(2);
          var regexBody = "";
          while (!this.isFinished()) {
            if (this.current() === "/" && this.previous() !== "\\") {
              this.forward();
              break;
            } else {
              regexBody += this.current();
              this.forward();
            }
          }
          var POSSIBLE_FLAGS = ["g", "i", "m", "y"];
          var regexFlags = "";
          while (!this.isFinished()) {
            var isCurrentAFlag = POSSIBLE_FLAGS.indexOf(this.current()) !== -1;
            if (isCurrentAFlag) {
              regexFlags += this.current();
              this.forward();
            } else {
              break;
            }
          }
          return token(TOKEN_REGEX, {
            body: regexBody,
            flags: regexFlags
          }, lineno, colno);
        } else if (delimChars.indexOf(cur) !== -1) {
          this.forward();
          var complexOps = ["==", "===", "!=", "!==", "<=", ">=", "//", "**"];
          var curComplex = cur + this.current();
          var type;
          if (lib.indexOf(complexOps, curComplex) !== -1) {
            this.forward();
            cur = curComplex;
            if (lib.indexOf(complexOps, curComplex + this.current()) !== -1) {
              cur = curComplex + this.current();
              this.forward();
            }
          }
          switch (cur) {
            case "(":
              type = TOKEN_LEFT_PAREN;
              break;
            case ")":
              type = TOKEN_RIGHT_PAREN;
              break;
            case "[":
              type = TOKEN_LEFT_BRACKET;
              break;
            case "]":
              type = TOKEN_RIGHT_BRACKET;
              break;
            case "{":
              type = TOKEN_LEFT_CURLY;
              break;
            case "}":
              type = TOKEN_RIGHT_CURLY;
              break;
            case ",":
              type = TOKEN_COMMA;
              break;
            case ":":
              type = TOKEN_COLON;
              break;
            case "~":
              type = TOKEN_TILDE;
              break;
            case "|":
              type = TOKEN_PIPE;
              break;
            default:
              type = TOKEN_OPERATOR;
          }
          return token(type, cur, lineno, colno);
        } else {
          tok = this._extractUntil(whitespaceChars + delimChars);
          if (tok.match(/^[-+]?[0-9]+$/)) {
            if (this.current() === ".") {
              this.forward();
              var dec = this._extract(intChars);
              return token(TOKEN_FLOAT, tok + "." + dec, lineno, colno);
            } else {
              return token(TOKEN_INT, tok, lineno, colno);
            }
          } else if (tok.match(/^(true|false)$/)) {
            return token(TOKEN_BOOLEAN, tok, lineno, colno);
          } else if (tok === "none") {
            return token(TOKEN_NONE, tok, lineno, colno);
          } else if (tok === "null") {
            return token(TOKEN_NONE, tok, lineno, colno);
          } else if (tok) {
            return token(TOKEN_SYMBOL, tok, lineno, colno);
          } else {
            throw new Error("Unexpected value while parsing: " + tok);
          }
        }
      } else {
        var beginChars = this.tags.BLOCK_START.charAt(0) + this.tags.VARIABLE_START.charAt(0) + this.tags.COMMENT_START.charAt(0) + this.tags.COMMENT_END.charAt(0);
        if (this.isFinished()) {
          return null;
        } else if ((tok = this._extractString(this.tags.BLOCK_START + "-")) || (tok = this._extractString(this.tags.BLOCK_START))) {
          this.in_code = true;
          return token(TOKEN_BLOCK_START, tok, lineno, colno);
        } else if ((tok = this._extractString(this.tags.VARIABLE_START + "-")) || (tok = this._extractString(this.tags.VARIABLE_START))) {
          this.in_code = true;
          return token(TOKEN_VARIABLE_START, tok, lineno, colno);
        } else {
          tok = "";
          var data;
          var inComment = false;
          if (this._matches(this.tags.COMMENT_START)) {
            inComment = true;
            tok = this._extractString(this.tags.COMMENT_START);
          }
          while ((data = this._extractUntil(beginChars)) !== null) {
            tok += data;
            if ((this._matches(this.tags.BLOCK_START) || this._matches(this.tags.VARIABLE_START) || this._matches(this.tags.COMMENT_START)) && !inComment) {
              if (this.lstripBlocks && this._matches(this.tags.BLOCK_START) && this.colno > 0 && this.colno <= tok.length) {
                var lastLine = tok.slice(-this.colno);
                if (/^\s+$/.test(lastLine)) {
                  tok = tok.slice(0, -this.colno);
                  if (!tok.length) {
                    return this.nextToken();
                  }
                }
              }
              break;
            } else if (this._matches(this.tags.COMMENT_END)) {
              if (!inComment) {
                throw new Error("unexpected end of comment");
              }
              tok += this._extractString(this.tags.COMMENT_END);
              break;
            } else {
              tok += this.current();
              this.forward();
            }
          }
          if (data === null && inComment) {
            throw new Error("expected end of comment, got end of file");
          }
          return token(inComment ? TOKEN_COMMENT : TOKEN_DATA, tok, lineno, colno);
        }
      }
    };
    _proto._parseString = function _parseString(delimiter) {
      this.forward();
      var str = "";
      while (!this.isFinished() && this.current() !== delimiter) {
        var cur = this.current();
        if (cur === "\\") {
          this.forward();
          switch (this.current()) {
            case "n":
              str += `
`;
              break;
            case "t":
              str += "\t";
              break;
            case "r":
              str += "\r";
              break;
            default:
              str += this.current();
          }
          this.forward();
        } else {
          str += cur;
          this.forward();
        }
      }
      this.forward();
      return str;
    };
    _proto._matches = function _matches(str) {
      if (this.index + str.length > this.len) {
        return null;
      }
      var m = this.str.slice(this.index, this.index + str.length);
      return m === str;
    };
    _proto._extractString = function _extractString(str) {
      if (this._matches(str)) {
        this.forwardN(str.length);
        return str;
      }
      return null;
    };
    _proto._extractUntil = function _extractUntil(charString) {
      return this._extractMatching(true, charString || "");
    };
    _proto._extract = function _extract(charString) {
      return this._extractMatching(false, charString);
    };
    _proto._extractMatching = function _extractMatching(breakOnMatch, charString) {
      if (this.isFinished()) {
        return null;
      }
      var first = charString.indexOf(this.current());
      if (breakOnMatch && first === -1 || !breakOnMatch && first !== -1) {
        var t = this.current();
        this.forward();
        var idx = charString.indexOf(this.current());
        while ((breakOnMatch && idx === -1 || !breakOnMatch && idx !== -1) && !this.isFinished()) {
          t += this.current();
          this.forward();
          idx = charString.indexOf(this.current());
        }
        return t;
      }
      return "";
    };
    _proto._extractRegex = function _extractRegex(regex) {
      var matches = this.currentStr().match(regex);
      if (!matches) {
        return null;
      }
      this.forwardN(matches[0].length);
      return matches;
    };
    _proto.isFinished = function isFinished() {
      return this.index >= this.len;
    };
    _proto.forwardN = function forwardN(n) {
      for (var i = 0;i < n; i++) {
        this.forward();
      }
    };
    _proto.forward = function forward() {
      this.index++;
      if (this.previous() === `
`) {
        this.lineno++;
        this.colno = 0;
      } else {
        this.colno++;
      }
    };
    _proto.backN = function backN(n) {
      for (var i = 0;i < n; i++) {
        this.back();
      }
    };
    _proto.back = function back() {
      this.index--;
      if (this.current() === `
`) {
        this.lineno--;
        var idx = this.src.lastIndexOf(`
`, this.index - 1);
        if (idx === -1) {
          this.colno = this.index;
        } else {
          this.colno = this.index - idx;
        }
      } else {
        this.colno--;
      }
    };
    _proto.current = function current() {
      if (!this.isFinished()) {
        return this.str.charAt(this.index);
      }
      return "";
    };
    _proto.currentStr = function currentStr() {
      if (!this.isFinished()) {
        return this.str.substr(this.index);
      }
      return "";
    };
    _proto.previous = function previous() {
      return this.str.charAt(this.index - 1);
    };
    return Tokenizer;
  }();
  module.exports = {
    lex: function lex(src, opts) {
      return new Tokenizer(src, opts);
    },
    TOKEN_STRING,
    TOKEN_WHITESPACE,
    TOKEN_DATA,
    TOKEN_BLOCK_START,
    TOKEN_BLOCK_END,
    TOKEN_VARIABLE_START,
    TOKEN_VARIABLE_END,
    TOKEN_COMMENT,
    TOKEN_LEFT_PAREN,
    TOKEN_RIGHT_PAREN,
    TOKEN_LEFT_BRACKET,
    TOKEN_RIGHT_BRACKET,
    TOKEN_LEFT_CURLY,
    TOKEN_RIGHT_CURLY,
    TOKEN_OPERATOR,
    TOKEN_COMMA,
    TOKEN_COLON,
    TOKEN_TILDE,
    TOKEN_PIPE,
    TOKEN_INT,
    TOKEN_FLOAT,
    TOKEN_BOOLEAN,
    TOKEN_NONE,
    TOKEN_SYMBOL,
    TOKEN_SPECIAL,
    TOKEN_REGEX
  };
});

// node_modules/nunjucks/src/object.js
var require_object = __commonJS(function(exports, module) {
  function _defineProperties(target, props) {
    for (var i = 0;i < props.length; i++) {
      var descriptor = props[i];
      descriptor.enumerable = descriptor.enumerable || false;
      descriptor.configurable = true;
      if ("value" in descriptor)
        descriptor.writable = true;
      Object.defineProperty(target, _toPropertyKey(descriptor.key), descriptor);
    }
  }
  function _createClass(Constructor, protoProps, staticProps) {
    if (protoProps)
      _defineProperties(Constructor.prototype, protoProps);
    if (staticProps)
      _defineProperties(Constructor, staticProps);
    Object.defineProperty(Constructor, "prototype", { writable: false });
    return Constructor;
  }
  function _toPropertyKey(arg) {
    var key = _toPrimitive(arg, "string");
    return typeof key === "symbol" ? key : String(key);
  }
  function _toPrimitive(input, hint) {
    if (typeof input !== "object" || input === null)
      return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== undefined) {
      var res = prim.call(input, hint || "default");
      if (typeof res !== "object")
        return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var EventEmitter = __require("events");
  var lib = require_lib();
  function parentWrap(parent, prop) {
    if (typeof parent !== "function" || typeof prop !== "function") {
      return prop;
    }
    return function wrap() {
      var tmp = this.parent;
      this.parent = parent;
      var res = prop.apply(this, arguments);
      this.parent = tmp;
      return res;
    };
  }
  function extendClass(cls, name, props) {
    props = props || {};
    lib.keys(props).forEach(function(k) {
      props[k] = parentWrap(cls.prototype[k], props[k]);
    });
    var subclass = /* @__PURE__ */ function(_cls) {
      _inheritsLoose(subclass, _cls);
      function subclass() {
        return _cls.apply(this, arguments) || this;
      }
      _createClass(subclass, [{
        key: "typename",
        get: function get() {
          return name;
        }
      }]);
      return subclass;
    }(cls);
    lib._assign(subclass.prototype, props);
    return subclass;
  }
  var Obj = /* @__PURE__ */ function() {
    function Obj() {
      this.init.apply(this, arguments);
    }
    var _proto = Obj.prototype;
    _proto.init = function init() {};
    Obj.extend = function extend(name, props) {
      if (typeof name === "object") {
        props = name;
        name = "anonymous";
      }
      return extendClass(this, name, props);
    };
    _createClass(Obj, [{
      key: "typename",
      get: function get() {
        return this.constructor.name;
      }
    }]);
    return Obj;
  }();
  var EmitterObj = /* @__PURE__ */ function(_EventEmitter) {
    _inheritsLoose(EmitterObj, _EventEmitter);
    function EmitterObj() {
      var _this2;
      var _this;
      _this = _EventEmitter.call(this) || this;
      (_this2 = _this).init.apply(_this2, arguments);
      return _this;
    }
    var _proto2 = EmitterObj.prototype;
    _proto2.init = function init() {};
    EmitterObj.extend = function extend(name, props) {
      if (typeof name === "object") {
        props = name;
        name = "anonymous";
      }
      return extendClass(this, name, props);
    };
    _createClass(EmitterObj, [{
      key: "typename",
      get: function get() {
        return this.constructor.name;
      }
    }]);
    return EmitterObj;
  }(EventEmitter);
  module.exports = {
    Obj,
    EmitterObj
  };
});

// node_modules/nunjucks/src/nodes.js
var require_nodes = __commonJS(function(exports, module) {
  function _defineProperties(target, props) {
    for (var i = 0;i < props.length; i++) {
      var descriptor = props[i];
      descriptor.enumerable = descriptor.enumerable || false;
      descriptor.configurable = true;
      if ("value" in descriptor)
        descriptor.writable = true;
      Object.defineProperty(target, _toPropertyKey(descriptor.key), descriptor);
    }
  }
  function _createClass(Constructor, protoProps, staticProps) {
    if (protoProps)
      _defineProperties(Constructor.prototype, protoProps);
    if (staticProps)
      _defineProperties(Constructor, staticProps);
    Object.defineProperty(Constructor, "prototype", { writable: false });
    return Constructor;
  }
  function _toPropertyKey(arg) {
    var key = _toPrimitive(arg, "string");
    return typeof key === "symbol" ? key : String(key);
  }
  function _toPrimitive(input, hint) {
    if (typeof input !== "object" || input === null)
      return input;
    var prim = input[Symbol.toPrimitive];
    if (prim !== undefined) {
      var res = prim.call(input, hint || "default");
      if (typeof res !== "object")
        return res;
      throw new TypeError("@@toPrimitive must return a primitive value.");
    }
    return (hint === "string" ? String : Number)(input);
  }
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var _require = require_object();
  var Obj = _require.Obj;
  function traverseAndCheck(obj, type, results) {
    if (obj instanceof type) {
      results.push(obj);
    }
    if (obj instanceof Node) {
      obj.findAll(type, results);
    }
  }
  var Node = /* @__PURE__ */ function(_Obj) {
    _inheritsLoose(Node, _Obj);
    function Node() {
      return _Obj.apply(this, arguments) || this;
    }
    var _proto = Node.prototype;
    _proto.init = function init(lineno, colno) {
      var _arguments = arguments, _this = this;
      for (var _len = arguments.length, args = new Array(_len > 2 ? _len - 2 : 0), _key = 2;_key < _len; _key++) {
        args[_key - 2] = arguments[_key];
      }
      this.lineno = lineno;
      this.colno = colno;
      this.fields.forEach(function(field, i) {
        var val = _arguments[i + 2];
        if (val === undefined) {
          val = null;
        }
        _this[field] = val;
      });
    };
    _proto.findAll = function findAll(type, results) {
      var _this2 = this;
      results = results || [];
      if (this instanceof NodeList) {
        this.children.forEach(function(child) {
          return traverseAndCheck(child, type, results);
        });
      } else {
        this.fields.forEach(function(field) {
          return traverseAndCheck(_this2[field], type, results);
        });
      }
      return results;
    };
    _proto.iterFields = function iterFields(func) {
      var _this3 = this;
      this.fields.forEach(function(field) {
        func(_this3[field], field);
      });
    };
    return Node;
  }(Obj);
  var Value = /* @__PURE__ */ function(_Node) {
    _inheritsLoose(Value, _Node);
    function Value() {
      return _Node.apply(this, arguments) || this;
    }
    _createClass(Value, [{
      key: "typename",
      get: function get() {
        return "Value";
      }
    }, {
      key: "fields",
      get: function get() {
        return ["value"];
      }
    }]);
    return Value;
  }(Node);
  var NodeList = /* @__PURE__ */ function(_Node2) {
    _inheritsLoose(NodeList, _Node2);
    function NodeList() {
      return _Node2.apply(this, arguments) || this;
    }
    var _proto2 = NodeList.prototype;
    _proto2.init = function init(lineno, colno, nodes) {
      _Node2.prototype.init.call(this, lineno, colno, nodes || []);
    };
    _proto2.addChild = function addChild(node) {
      this.children.push(node);
    };
    _createClass(NodeList, [{
      key: "typename",
      get: function get() {
        return "NodeList";
      }
    }, {
      key: "fields",
      get: function get() {
        return ["children"];
      }
    }]);
    return NodeList;
  }(Node);
  var Root = NodeList.extend("Root");
  var Literal = Value.extend("Literal");
  var _Symbol = Value.extend("Symbol");
  var Group = NodeList.extend("Group");
  var ArrayNode = NodeList.extend("Array");
  var Pair = Node.extend("Pair", {
    fields: ["key", "value"]
  });
  var Dict = NodeList.extend("Dict");
  var LookupVal = Node.extend("LookupVal", {
    fields: ["target", "val"]
  });
  var If = Node.extend("If", {
    fields: ["cond", "body", "else_"]
  });
  var IfAsync = If.extend("IfAsync");
  var InlineIf = Node.extend("InlineIf", {
    fields: ["cond", "body", "else_"]
  });
  var For = Node.extend("For", {
    fields: ["arr", "name", "body", "else_"]
  });
  var AsyncEach = For.extend("AsyncEach");
  var AsyncAll = For.extend("AsyncAll");
  var Macro = Node.extend("Macro", {
    fields: ["name", "args", "body"]
  });
  var Caller = Macro.extend("Caller");
  var Import = Node.extend("Import", {
    fields: ["template", "target", "withContext"]
  });
  var FromImport = /* @__PURE__ */ function(_Node3) {
    _inheritsLoose(FromImport, _Node3);
    function FromImport() {
      return _Node3.apply(this, arguments) || this;
    }
    var _proto3 = FromImport.prototype;
    _proto3.init = function init(lineno, colno, template, names, withContext) {
      _Node3.prototype.init.call(this, lineno, colno, template, names || new NodeList, withContext);
    };
    _createClass(FromImport, [{
      key: "typename",
      get: function get() {
        return "FromImport";
      }
    }, {
      key: "fields",
      get: function get() {
        return ["template", "names", "withContext"];
      }
    }]);
    return FromImport;
  }(Node);
  var FunCall = Node.extend("FunCall", {
    fields: ["name", "args"]
  });
  var Filter = FunCall.extend("Filter");
  var FilterAsync = Filter.extend("FilterAsync", {
    fields: ["name", "args", "symbol"]
  });
  var KeywordArgs = Dict.extend("KeywordArgs");
  var Block = Node.extend("Block", {
    fields: ["name", "body"]
  });
  var Super = Node.extend("Super", {
    fields: ["blockName", "symbol"]
  });
  var TemplateRef = Node.extend("TemplateRef", {
    fields: ["template"]
  });
  var Extends = TemplateRef.extend("Extends");
  var Include = Node.extend("Include", {
    fields: ["template", "ignoreMissing"]
  });
  var Set2 = Node.extend("Set", {
    fields: ["targets", "value"]
  });
  var Switch = Node.extend("Switch", {
    fields: ["expr", "cases", "default"]
  });
  var Case = Node.extend("Case", {
    fields: ["cond", "body"]
  });
  var Output = NodeList.extend("Output");
  var Capture = Node.extend("Capture", {
    fields: ["body"]
  });
  var TemplateData = Literal.extend("TemplateData");
  var UnaryOp = Node.extend("UnaryOp", {
    fields: ["target"]
  });
  var BinOp = Node.extend("BinOp", {
    fields: ["left", "right"]
  });
  var In = BinOp.extend("In");
  var Is = BinOp.extend("Is");
  var Or = BinOp.extend("Or");
  var And = BinOp.extend("And");
  var Not = UnaryOp.extend("Not");
  var Add = BinOp.extend("Add");
  var Concat = BinOp.extend("Concat");
  var Sub = BinOp.extend("Sub");
  var Mul = BinOp.extend("Mul");
  var Div = BinOp.extend("Div");
  var FloorDiv = BinOp.extend("FloorDiv");
  var Mod = BinOp.extend("Mod");
  var Pow = BinOp.extend("Pow");
  var Neg = UnaryOp.extend("Neg");
  var Pos = UnaryOp.extend("Pos");
  var Compare = Node.extend("Compare", {
    fields: ["expr", "ops"]
  });
  var CompareOperand = Node.extend("CompareOperand", {
    fields: ["expr", "type"]
  });
  var CallExtension = Node.extend("CallExtension", {
    init: function init(ext, prop, args, contentArgs) {
      this.parent();
      this.extName = ext.__name || ext;
      this.prop = prop;
      this.args = args || new NodeList;
      this.contentArgs = contentArgs || [];
      this.autoescape = ext.autoescape;
    },
    fields: ["extName", "prop", "args", "contentArgs"]
  });
  var CallExtensionAsync = CallExtension.extend("CallExtensionAsync");
  function print(str, indent, inline) {
    var lines = str.split(`
`);
    lines.forEach(function(line, i) {
      if (line && (inline && i > 0 || !inline)) {
        process.stdout.write(" ".repeat(indent));
      }
      var nl = i === lines.length - 1 ? "" : `
`;
      process.stdout.write("" + line + nl);
    });
  }
  function printNodes(node, indent) {
    indent = indent || 0;
    print(node.typename + ": ", indent);
    if (node instanceof NodeList) {
      print(`
`);
      node.children.forEach(function(n) {
        printNodes(n, indent + 2);
      });
    } else if (node instanceof CallExtension) {
      print(node.extName + "." + node.prop + `
`);
      if (node.args) {
        printNodes(node.args, indent + 2);
      }
      if (node.contentArgs) {
        node.contentArgs.forEach(function(n) {
          printNodes(n, indent + 2);
        });
      }
    } else {
      var nodes = [];
      var props = null;
      node.iterFields(function(val, fieldName) {
        if (val instanceof Node) {
          nodes.push([fieldName, val]);
        } else {
          props = props || {};
          props[fieldName] = val;
        }
      });
      if (props) {
        print(JSON.stringify(props, null, 2) + `
`, null, true);
      } else {
        print(`
`);
      }
      nodes.forEach(function(_ref) {
        var fieldName = _ref[0], n = _ref[1];
        print("[" + fieldName + "] =>", indent + 2);
        printNodes(n, indent + 4);
      });
    }
  }
  module.exports = {
    Node,
    Root,
    NodeList,
    Value,
    Literal,
    Symbol: _Symbol,
    Group,
    Array: ArrayNode,
    Pair,
    Dict,
    Output,
    Capture,
    TemplateData,
    If,
    IfAsync,
    InlineIf,
    For,
    AsyncEach,
    AsyncAll,
    Macro,
    Caller,
    Import,
    FromImport,
    FunCall,
    Filter,
    FilterAsync,
    KeywordArgs,
    Block,
    Super,
    Extends,
    Include,
    Set: Set2,
    Switch,
    Case,
    LookupVal,
    BinOp,
    In,
    Is,
    Or,
    And,
    Not,
    Add,
    Concat,
    Sub,
    Mul,
    Div,
    FloorDiv,
    Mod,
    Pow,
    Neg,
    Pos,
    Compare,
    CompareOperand,
    CallExtension,
    CallExtensionAsync,
    printNodes
  };
});

// node_modules/nunjucks/src/parser.js
var require_parser = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var lexer = require_lexer();
  var nodes = require_nodes();
  var Obj = require_object().Obj;
  var lib = require_lib();
  var Parser = /* @__PURE__ */ function(_Obj) {
    _inheritsLoose(Parser, _Obj);
    function Parser() {
      return _Obj.apply(this, arguments) || this;
    }
    var _proto = Parser.prototype;
    _proto.init = function init(tokens) {
      this.tokens = tokens;
      this.peeked = null;
      this.breakOnBlocks = null;
      this.dropLeadingWhitespace = false;
      this.extensions = [];
    };
    _proto.nextToken = function nextToken(withWhitespace) {
      var tok;
      if (this.peeked) {
        if (!withWhitespace && this.peeked.type === lexer.TOKEN_WHITESPACE) {
          this.peeked = null;
        } else {
          tok = this.peeked;
          this.peeked = null;
          return tok;
        }
      }
      tok = this.tokens.nextToken();
      if (!withWhitespace) {
        while (tok && tok.type === lexer.TOKEN_WHITESPACE) {
          tok = this.tokens.nextToken();
        }
      }
      return tok;
    };
    _proto.peekToken = function peekToken() {
      this.peeked = this.peeked || this.nextToken();
      return this.peeked;
    };
    _proto.pushToken = function pushToken(tok) {
      if (this.peeked) {
        throw new Error("pushToken: can only push one token on between reads");
      }
      this.peeked = tok;
    };
    _proto.error = function error(msg, lineno, colno) {
      if (lineno === undefined || colno === undefined) {
        var tok = this.peekToken() || {};
        lineno = tok.lineno;
        colno = tok.colno;
      }
      if (lineno !== undefined) {
        lineno += 1;
      }
      if (colno !== undefined) {
        colno += 1;
      }
      return new lib.TemplateError(msg, lineno, colno);
    };
    _proto.fail = function fail(msg, lineno, colno) {
      throw this.error(msg, lineno, colno);
    };
    _proto.skip = function skip(type) {
      var tok = this.nextToken();
      if (!tok || tok.type !== type) {
        this.pushToken(tok);
        return false;
      }
      return true;
    };
    _proto.expect = function expect(type) {
      var tok = this.nextToken();
      if (tok.type !== type) {
        this.fail("expected " + type + ", got " + tok.type, tok.lineno, tok.colno);
      }
      return tok;
    };
    _proto.skipValue = function skipValue(type, val) {
      var tok = this.nextToken();
      if (!tok || tok.type !== type || tok.value !== val) {
        this.pushToken(tok);
        return false;
      }
      return true;
    };
    _proto.skipSymbol = function skipSymbol(val) {
      return this.skipValue(lexer.TOKEN_SYMBOL, val);
    };
    _proto.advanceAfterBlockEnd = function advanceAfterBlockEnd(name) {
      var tok;
      if (!name) {
        tok = this.peekToken();
        if (!tok) {
          this.fail("unexpected end of file");
        }
        if (tok.type !== lexer.TOKEN_SYMBOL) {
          this.fail("advanceAfterBlockEnd: expected symbol token or " + "explicit name to be passed");
        }
        name = this.nextToken().value;
      }
      tok = this.nextToken();
      if (tok && tok.type === lexer.TOKEN_BLOCK_END) {
        if (tok.value.charAt(0) === "-") {
          this.dropLeadingWhitespace = true;
        }
      } else {
        this.fail("expected block end in " + name + " statement");
      }
      return tok;
    };
    _proto.advanceAfterVariableEnd = function advanceAfterVariableEnd() {
      var tok = this.nextToken();
      if (tok && tok.type === lexer.TOKEN_VARIABLE_END) {
        this.dropLeadingWhitespace = tok.value.charAt(tok.value.length - this.tokens.tags.VARIABLE_END.length - 1) === "-";
      } else {
        this.pushToken(tok);
        this.fail("expected variable end");
      }
    };
    _proto.parseFor = function parseFor() {
      var forTok = this.peekToken();
      var node;
      var endBlock;
      if (this.skipSymbol("for")) {
        node = new nodes.For(forTok.lineno, forTok.colno);
        endBlock = "endfor";
      } else if (this.skipSymbol("asyncEach")) {
        node = new nodes.AsyncEach(forTok.lineno, forTok.colno);
        endBlock = "endeach";
      } else if (this.skipSymbol("asyncAll")) {
        node = new nodes.AsyncAll(forTok.lineno, forTok.colno);
        endBlock = "endall";
      } else {
        this.fail("parseFor: expected for{Async}", forTok.lineno, forTok.colno);
      }
      node.name = this.parsePrimary();
      if (!(node.name instanceof nodes.Symbol)) {
        this.fail("parseFor: variable name expected for loop");
      }
      var type = this.peekToken().type;
      if (type === lexer.TOKEN_COMMA) {
        var key = node.name;
        node.name = new nodes.Array(key.lineno, key.colno);
        node.name.addChild(key);
        while (this.skip(lexer.TOKEN_COMMA)) {
          var prim = this.parsePrimary();
          node.name.addChild(prim);
        }
      }
      if (!this.skipSymbol("in")) {
        this.fail('parseFor: expected "in" keyword for loop', forTok.lineno, forTok.colno);
      }
      node.arr = this.parseExpression();
      this.advanceAfterBlockEnd(forTok.value);
      node.body = this.parseUntilBlocks(endBlock, "else");
      if (this.skipSymbol("else")) {
        this.advanceAfterBlockEnd("else");
        node.else_ = this.parseUntilBlocks(endBlock);
      }
      this.advanceAfterBlockEnd();
      return node;
    };
    _proto.parseMacro = function parseMacro() {
      var macroTok = this.peekToken();
      if (!this.skipSymbol("macro")) {
        this.fail("expected macro");
      }
      var name = this.parsePrimary(true);
      var args = this.parseSignature();
      var node = new nodes.Macro(macroTok.lineno, macroTok.colno, name, args);
      this.advanceAfterBlockEnd(macroTok.value);
      node.body = this.parseUntilBlocks("endmacro");
      this.advanceAfterBlockEnd();
      return node;
    };
    _proto.parseCall = function parseCall() {
      var callTok = this.peekToken();
      if (!this.skipSymbol("call")) {
        this.fail("expected call");
      }
      var callerArgs = this.parseSignature(true) || new nodes.NodeList;
      var macroCall = this.parsePrimary();
      this.advanceAfterBlockEnd(callTok.value);
      var body = this.parseUntilBlocks("endcall");
      this.advanceAfterBlockEnd();
      var callerName = new nodes.Symbol(callTok.lineno, callTok.colno, "caller");
      var callerNode = new nodes.Caller(callTok.lineno, callTok.colno, callerName, callerArgs, body);
      var args = macroCall.args.children;
      if (!(args[args.length - 1] instanceof nodes.KeywordArgs)) {
        args.push(new nodes.KeywordArgs);
      }
      var kwargs = args[args.length - 1];
      kwargs.addChild(new nodes.Pair(callTok.lineno, callTok.colno, callerName, callerNode));
      return new nodes.Output(callTok.lineno, callTok.colno, [macroCall]);
    };
    _proto.parseWithContext = function parseWithContext() {
      var tok = this.peekToken();
      var withContext = null;
      if (this.skipSymbol("with")) {
        withContext = true;
      } else if (this.skipSymbol("without")) {
        withContext = false;
      }
      if (withContext !== null) {
        if (!this.skipSymbol("context")) {
          this.fail("parseFrom: expected context after with/without", tok.lineno, tok.colno);
        }
      }
      return withContext;
    };
    _proto.parseImport = function parseImport() {
      var importTok = this.peekToken();
      if (!this.skipSymbol("import")) {
        this.fail("parseImport: expected import", importTok.lineno, importTok.colno);
      }
      var template = this.parseExpression();
      if (!this.skipSymbol("as")) {
        this.fail('parseImport: expected "as" keyword', importTok.lineno, importTok.colno);
      }
      var target = this.parseExpression();
      var withContext = this.parseWithContext();
      var node = new nodes.Import(importTok.lineno, importTok.colno, template, target, withContext);
      this.advanceAfterBlockEnd(importTok.value);
      return node;
    };
    _proto.parseFrom = function parseFrom() {
      var fromTok = this.peekToken();
      if (!this.skipSymbol("from")) {
        this.fail("parseFrom: expected from");
      }
      var template = this.parseExpression();
      if (!this.skipSymbol("import")) {
        this.fail("parseFrom: expected import", fromTok.lineno, fromTok.colno);
      }
      var names = new nodes.NodeList;
      var withContext;
      while (true) {
        var nextTok = this.peekToken();
        if (nextTok.type === lexer.TOKEN_BLOCK_END) {
          if (!names.children.length) {
            this.fail("parseFrom: Expected at least one import name", fromTok.lineno, fromTok.colno);
          }
          if (nextTok.value.charAt(0) === "-") {
            this.dropLeadingWhitespace = true;
          }
          this.nextToken();
          break;
        }
        if (names.children.length > 0 && !this.skip(lexer.TOKEN_COMMA)) {
          this.fail("parseFrom: expected comma", fromTok.lineno, fromTok.colno);
        }
        var name = this.parsePrimary();
        if (name.value.charAt(0) === "_") {
          this.fail("parseFrom: names starting with an underscore cannot be imported", name.lineno, name.colno);
        }
        if (this.skipSymbol("as")) {
          var alias = this.parsePrimary();
          names.addChild(new nodes.Pair(name.lineno, name.colno, name, alias));
        } else {
          names.addChild(name);
        }
        withContext = this.parseWithContext();
      }
      return new nodes.FromImport(fromTok.lineno, fromTok.colno, template, names, withContext);
    };
    _proto.parseBlock = function parseBlock() {
      var tag = this.peekToken();
      if (!this.skipSymbol("block")) {
        this.fail("parseBlock: expected block", tag.lineno, tag.colno);
      }
      var node = new nodes.Block(tag.lineno, tag.colno);
      node.name = this.parsePrimary();
      if (!(node.name instanceof nodes.Symbol)) {
        this.fail("parseBlock: variable name expected", tag.lineno, tag.colno);
      }
      this.advanceAfterBlockEnd(tag.value);
      node.body = this.parseUntilBlocks("endblock");
      this.skipSymbol("endblock");
      this.skipSymbol(node.name.value);
      var tok = this.peekToken();
      if (!tok) {
        this.fail("parseBlock: expected endblock, got end of file");
      }
      this.advanceAfterBlockEnd(tok.value);
      return node;
    };
    _proto.parseExtends = function parseExtends() {
      var tagName = "extends";
      var tag = this.peekToken();
      if (!this.skipSymbol(tagName)) {
        this.fail("parseTemplateRef: expected " + tagName);
      }
      var node = new nodes.Extends(tag.lineno, tag.colno);
      node.template = this.parseExpression();
      this.advanceAfterBlockEnd(tag.value);
      return node;
    };
    _proto.parseInclude = function parseInclude() {
      var tagName = "include";
      var tag = this.peekToken();
      if (!this.skipSymbol(tagName)) {
        this.fail("parseInclude: expected " + tagName);
      }
      var node = new nodes.Include(tag.lineno, tag.colno);
      node.template = this.parseExpression();
      if (this.skipSymbol("ignore") && this.skipSymbol("missing")) {
        node.ignoreMissing = true;
      }
      this.advanceAfterBlockEnd(tag.value);
      return node;
    };
    _proto.parseIf = function parseIf() {
      var tag = this.peekToken();
      var node;
      if (this.skipSymbol("if") || this.skipSymbol("elif") || this.skipSymbol("elseif")) {
        node = new nodes.If(tag.lineno, tag.colno);
      } else if (this.skipSymbol("ifAsync")) {
        node = new nodes.IfAsync(tag.lineno, tag.colno);
      } else {
        this.fail("parseIf: expected if, elif, or elseif", tag.lineno, tag.colno);
      }
      node.cond = this.parseExpression();
      this.advanceAfterBlockEnd(tag.value);
      node.body = this.parseUntilBlocks("elif", "elseif", "else", "endif");
      var tok = this.peekToken();
      switch (tok && tok.value) {
        case "elseif":
        case "elif":
          node.else_ = this.parseIf();
          break;
        case "else":
          this.advanceAfterBlockEnd();
          node.else_ = this.parseUntilBlocks("endif");
          this.advanceAfterBlockEnd();
          break;
        case "endif":
          node.else_ = null;
          this.advanceAfterBlockEnd();
          break;
        default:
          this.fail("parseIf: expected elif, else, or endif, got end of file");
      }
      return node;
    };
    _proto.parseSet = function parseSet() {
      var tag = this.peekToken();
      if (!this.skipSymbol("set")) {
        this.fail("parseSet: expected set", tag.lineno, tag.colno);
      }
      var node = new nodes.Set(tag.lineno, tag.colno, []);
      var target;
      while (target = this.parsePrimary()) {
        node.targets.push(target);
        if (!this.skip(lexer.TOKEN_COMMA)) {
          break;
        }
      }
      if (!this.skipValue(lexer.TOKEN_OPERATOR, "=")) {
        if (!this.skip(lexer.TOKEN_BLOCK_END)) {
          this.fail("parseSet: expected = or block end in set tag", tag.lineno, tag.colno);
        } else {
          node.body = new nodes.Capture(tag.lineno, tag.colno, this.parseUntilBlocks("endset"));
          node.value = null;
          this.advanceAfterBlockEnd();
        }
      } else {
        node.value = this.parseExpression();
        this.advanceAfterBlockEnd(tag.value);
      }
      return node;
    };
    _proto.parseSwitch = function parseSwitch() {
      var switchStart = "switch";
      var switchEnd = "endswitch";
      var caseStart = "case";
      var caseDefault = "default";
      var tag = this.peekToken();
      if (!this.skipSymbol(switchStart) && !this.skipSymbol(caseStart) && !this.skipSymbol(caseDefault)) {
        this.fail('parseSwitch: expected "switch," "case" or "default"', tag.lineno, tag.colno);
      }
      var expr = this.parseExpression();
      this.advanceAfterBlockEnd(switchStart);
      this.parseUntilBlocks(caseStart, caseDefault, switchEnd);
      var tok = this.peekToken();
      var cases = [];
      var defaultCase;
      do {
        this.skipSymbol(caseStart);
        var cond = this.parseExpression();
        this.advanceAfterBlockEnd(switchStart);
        var body = this.parseUntilBlocks(caseStart, caseDefault, switchEnd);
        cases.push(new nodes.Case(tok.line, tok.col, cond, body));
        tok = this.peekToken();
      } while (tok && tok.value === caseStart);
      switch (tok.value) {
        case caseDefault:
          this.advanceAfterBlockEnd();
          defaultCase = this.parseUntilBlocks(switchEnd);
          this.advanceAfterBlockEnd();
          break;
        case switchEnd:
          this.advanceAfterBlockEnd();
          break;
        default:
          this.fail('parseSwitch: expected "case," "default" or "endswitch," got EOF.');
      }
      return new nodes.Switch(tag.lineno, tag.colno, expr, cases, defaultCase);
    };
    _proto.parseStatement = function parseStatement() {
      var tok = this.peekToken();
      var node;
      if (tok.type !== lexer.TOKEN_SYMBOL) {
        this.fail("tag name expected", tok.lineno, tok.colno);
      }
      if (this.breakOnBlocks && lib.indexOf(this.breakOnBlocks, tok.value) !== -1) {
        return null;
      }
      switch (tok.value) {
        case "raw":
          return this.parseRaw();
        case "verbatim":
          return this.parseRaw("verbatim");
        case "if":
        case "ifAsync":
          return this.parseIf();
        case "for":
        case "asyncEach":
        case "asyncAll":
          return this.parseFor();
        case "block":
          return this.parseBlock();
        case "extends":
          return this.parseExtends();
        case "include":
          return this.parseInclude();
        case "set":
          return this.parseSet();
        case "macro":
          return this.parseMacro();
        case "call":
          return this.parseCall();
        case "import":
          return this.parseImport();
        case "from":
          return this.parseFrom();
        case "filter":
          return this.parseFilterStatement();
        case "switch":
          return this.parseSwitch();
        default:
          if (this.extensions.length) {
            for (var i = 0;i < this.extensions.length; i++) {
              var ext = this.extensions[i];
              if (lib.indexOf(ext.tags || [], tok.value) !== -1) {
                return ext.parse(this, nodes, lexer);
              }
            }
          }
          this.fail("unknown block tag: " + tok.value, tok.lineno, tok.colno);
      }
      return node;
    };
    _proto.parseRaw = function parseRaw(tagName) {
      tagName = tagName || "raw";
      var endTagName = "end" + tagName;
      var rawBlockRegex = new RegExp("([\\s\\S]*?){%\\s*(" + tagName + "|" + endTagName + ")\\s*(?=%})%}");
      var rawLevel = 1;
      var str = "";
      var matches = null;
      var begun = this.advanceAfterBlockEnd();
      while ((matches = this.tokens._extractRegex(rawBlockRegex)) && rawLevel > 0) {
        var all = matches[0];
        var pre = matches[1];
        var blockName = matches[2];
        if (blockName === tagName) {
          rawLevel += 1;
        } else if (blockName === endTagName) {
          rawLevel -= 1;
        }
        if (rawLevel === 0) {
          str += pre;
          this.tokens.backN(all.length - pre.length);
        } else {
          str += all;
        }
      }
      return new nodes.Output(begun.lineno, begun.colno, [new nodes.TemplateData(begun.lineno, begun.colno, str)]);
    };
    _proto.parsePostfix = function parsePostfix(node) {
      var lookup;
      var tok = this.peekToken();
      while (tok) {
        if (tok.type === lexer.TOKEN_LEFT_PAREN) {
          node = new nodes.FunCall(tok.lineno, tok.colno, node, this.parseSignature());
        } else if (tok.type === lexer.TOKEN_LEFT_BRACKET) {
          lookup = this.parseAggregate();
          if (lookup.children.length > 1) {
            this.fail("invalid index");
          }
          node = new nodes.LookupVal(tok.lineno, tok.colno, node, lookup.children[0]);
        } else if (tok.type === lexer.TOKEN_OPERATOR && tok.value === ".") {
          this.nextToken();
          var val = this.nextToken();
          if (val.type !== lexer.TOKEN_SYMBOL) {
            this.fail("expected name as lookup value, got " + val.value, val.lineno, val.colno);
          }
          lookup = new nodes.Literal(val.lineno, val.colno, val.value);
          node = new nodes.LookupVal(tok.lineno, tok.colno, node, lookup);
        } else {
          break;
        }
        tok = this.peekToken();
      }
      return node;
    };
    _proto.parseExpression = function parseExpression() {
      var node = this.parseInlineIf();
      return node;
    };
    _proto.parseInlineIf = function parseInlineIf() {
      var node = this.parseOr();
      if (this.skipSymbol("if")) {
        var condNode = this.parseOr();
        var bodyNode = node;
        node = new nodes.InlineIf(node.lineno, node.colno);
        node.body = bodyNode;
        node.cond = condNode;
        if (this.skipSymbol("else")) {
          node.else_ = this.parseOr();
        } else {
          node.else_ = null;
        }
      }
      return node;
    };
    _proto.parseOr = function parseOr() {
      var node = this.parseAnd();
      while (this.skipSymbol("or")) {
        var node2 = this.parseAnd();
        node = new nodes.Or(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseAnd = function parseAnd() {
      var node = this.parseNot();
      while (this.skipSymbol("and")) {
        var node2 = this.parseNot();
        node = new nodes.And(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseNot = function parseNot() {
      var tok = this.peekToken();
      if (this.skipSymbol("not")) {
        return new nodes.Not(tok.lineno, tok.colno, this.parseNot());
      }
      return this.parseIn();
    };
    _proto.parseIn = function parseIn() {
      var node = this.parseIs();
      while (true) {
        var tok = this.nextToken();
        if (!tok) {
          break;
        }
        var invert = tok.type === lexer.TOKEN_SYMBOL && tok.value === "not";
        if (!invert) {
          this.pushToken(tok);
        }
        if (this.skipSymbol("in")) {
          var node2 = this.parseIs();
          node = new nodes.In(node.lineno, node.colno, node, node2);
          if (invert) {
            node = new nodes.Not(node.lineno, node.colno, node);
          }
        } else {
          if (invert) {
            this.pushToken(tok);
          }
          break;
        }
      }
      return node;
    };
    _proto.parseIs = function parseIs() {
      var node = this.parseCompare();
      if (this.skipSymbol("is")) {
        var not = this.skipSymbol("not");
        var node2 = this.parseCompare();
        node = new nodes.Is(node.lineno, node.colno, node, node2);
        if (not) {
          node = new nodes.Not(node.lineno, node.colno, node);
        }
      }
      return node;
    };
    _proto.parseCompare = function parseCompare() {
      var compareOps = ["==", "===", "!=", "!==", "<", ">", "<=", ">="];
      var expr = this.parseConcat();
      var ops = [];
      while (true) {
        var tok = this.nextToken();
        if (!tok) {
          break;
        } else if (compareOps.indexOf(tok.value) !== -1) {
          ops.push(new nodes.CompareOperand(tok.lineno, tok.colno, this.parseConcat(), tok.value));
        } else {
          this.pushToken(tok);
          break;
        }
      }
      if (ops.length) {
        return new nodes.Compare(ops[0].lineno, ops[0].colno, expr, ops);
      } else {
        return expr;
      }
    };
    _proto.parseConcat = function parseConcat() {
      var node = this.parseAdd();
      while (this.skipValue(lexer.TOKEN_TILDE, "~")) {
        var node2 = this.parseAdd();
        node = new nodes.Concat(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseAdd = function parseAdd() {
      var node = this.parseSub();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "+")) {
        var node2 = this.parseSub();
        node = new nodes.Add(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseSub = function parseSub() {
      var node = this.parseMul();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "-")) {
        var node2 = this.parseMul();
        node = new nodes.Sub(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseMul = function parseMul() {
      var node = this.parseDiv();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "*")) {
        var node2 = this.parseDiv();
        node = new nodes.Mul(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseDiv = function parseDiv() {
      var node = this.parseFloorDiv();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "/")) {
        var node2 = this.parseFloorDiv();
        node = new nodes.Div(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseFloorDiv = function parseFloorDiv() {
      var node = this.parseMod();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "//")) {
        var node2 = this.parseMod();
        node = new nodes.FloorDiv(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseMod = function parseMod() {
      var node = this.parsePow();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "%")) {
        var node2 = this.parsePow();
        node = new nodes.Mod(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parsePow = function parsePow() {
      var node = this.parseUnary();
      while (this.skipValue(lexer.TOKEN_OPERATOR, "**")) {
        var node2 = this.parseUnary();
        node = new nodes.Pow(node.lineno, node.colno, node, node2);
      }
      return node;
    };
    _proto.parseUnary = function parseUnary(noFilters) {
      var tok = this.peekToken();
      var node;
      if (this.skipValue(lexer.TOKEN_OPERATOR, "-")) {
        node = new nodes.Neg(tok.lineno, tok.colno, this.parseUnary(true));
      } else if (this.skipValue(lexer.TOKEN_OPERATOR, "+")) {
        node = new nodes.Pos(tok.lineno, tok.colno, this.parseUnary(true));
      } else {
        node = this.parsePrimary();
      }
      if (!noFilters) {
        node = this.parseFilter(node);
      }
      return node;
    };
    _proto.parsePrimary = function parsePrimary(noPostfix) {
      var tok = this.nextToken();
      var val;
      var node = null;
      if (!tok) {
        this.fail("expected expression, got end of file");
      } else if (tok.type === lexer.TOKEN_STRING) {
        val = tok.value;
      } else if (tok.type === lexer.TOKEN_INT) {
        val = parseInt(tok.value, 10);
      } else if (tok.type === lexer.TOKEN_FLOAT) {
        val = parseFloat(tok.value);
      } else if (tok.type === lexer.TOKEN_BOOLEAN) {
        if (tok.value === "true") {
          val = true;
        } else if (tok.value === "false") {
          val = false;
        } else {
          this.fail("invalid boolean: " + tok.value, tok.lineno, tok.colno);
        }
      } else if (tok.type === lexer.TOKEN_NONE) {
        val = null;
      } else if (tok.type === lexer.TOKEN_REGEX) {
        val = new RegExp(tok.value.body, tok.value.flags);
      }
      if (val !== undefined) {
        node = new nodes.Literal(tok.lineno, tok.colno, val);
      } else if (tok.type === lexer.TOKEN_SYMBOL) {
        node = new nodes.Symbol(tok.lineno, tok.colno, tok.value);
      } else {
        this.pushToken(tok);
        node = this.parseAggregate();
      }
      if (!noPostfix) {
        node = this.parsePostfix(node);
      }
      if (node) {
        return node;
      } else {
        throw this.error("unexpected token: " + tok.value, tok.lineno, tok.colno);
      }
    };
    _proto.parseFilterName = function parseFilterName() {
      var tok = this.expect(lexer.TOKEN_SYMBOL);
      var name = tok.value;
      while (this.skipValue(lexer.TOKEN_OPERATOR, ".")) {
        name += "." + this.expect(lexer.TOKEN_SYMBOL).value;
      }
      return new nodes.Symbol(tok.lineno, tok.colno, name);
    };
    _proto.parseFilterArgs = function parseFilterArgs(node) {
      if (this.peekToken().type === lexer.TOKEN_LEFT_PAREN) {
        var call = this.parsePostfix(node);
        return call.args.children;
      }
      return [];
    };
    _proto.parseFilter = function parseFilter(node) {
      while (this.skip(lexer.TOKEN_PIPE)) {
        var name = this.parseFilterName();
        node = new nodes.Filter(name.lineno, name.colno, name, new nodes.NodeList(name.lineno, name.colno, [node].concat(this.parseFilterArgs(node))));
      }
      return node;
    };
    _proto.parseFilterStatement = function parseFilterStatement() {
      var filterTok = this.peekToken();
      if (!this.skipSymbol("filter")) {
        this.fail("parseFilterStatement: expected filter");
      }
      var name = this.parseFilterName();
      var args = this.parseFilterArgs(name);
      this.advanceAfterBlockEnd(filterTok.value);
      var body = new nodes.Capture(name.lineno, name.colno, this.parseUntilBlocks("endfilter"));
      this.advanceAfterBlockEnd();
      var node = new nodes.Filter(name.lineno, name.colno, name, new nodes.NodeList(name.lineno, name.colno, [body].concat(args)));
      return new nodes.Output(name.lineno, name.colno, [node]);
    };
    _proto.parseAggregate = function parseAggregate() {
      var tok = this.nextToken();
      var node;
      switch (tok.type) {
        case lexer.TOKEN_LEFT_PAREN:
          node = new nodes.Group(tok.lineno, tok.colno);
          break;
        case lexer.TOKEN_LEFT_BRACKET:
          node = new nodes.Array(tok.lineno, tok.colno);
          break;
        case lexer.TOKEN_LEFT_CURLY:
          node = new nodes.Dict(tok.lineno, tok.colno);
          break;
        default:
          return null;
      }
      while (true) {
        var type = this.peekToken().type;
        if (type === lexer.TOKEN_RIGHT_PAREN || type === lexer.TOKEN_RIGHT_BRACKET || type === lexer.TOKEN_RIGHT_CURLY) {
          this.nextToken();
          break;
        }
        if (node.children.length > 0) {
          if (!this.skip(lexer.TOKEN_COMMA)) {
            this.fail("parseAggregate: expected comma after expression", tok.lineno, tok.colno);
          }
        }
        if (node instanceof nodes.Dict) {
          var key = this.parsePrimary();
          if (!this.skip(lexer.TOKEN_COLON)) {
            this.fail("parseAggregate: expected colon after dict key", tok.lineno, tok.colno);
          }
          var value = this.parseExpression();
          node.addChild(new nodes.Pair(key.lineno, key.colno, key, value));
        } else {
          var expr = this.parseExpression();
          node.addChild(expr);
        }
      }
      return node;
    };
    _proto.parseSignature = function parseSignature(tolerant, noParens) {
      var tok = this.peekToken();
      if (!noParens && tok.type !== lexer.TOKEN_LEFT_PAREN) {
        if (tolerant) {
          return null;
        } else {
          this.fail("expected arguments", tok.lineno, tok.colno);
        }
      }
      if (tok.type === lexer.TOKEN_LEFT_PAREN) {
        tok = this.nextToken();
      }
      var args = new nodes.NodeList(tok.lineno, tok.colno);
      var kwargs = new nodes.KeywordArgs(tok.lineno, tok.colno);
      var checkComma = false;
      while (true) {
        tok = this.peekToken();
        if (!noParens && tok.type === lexer.TOKEN_RIGHT_PAREN) {
          this.nextToken();
          break;
        } else if (noParens && tok.type === lexer.TOKEN_BLOCK_END) {
          break;
        }
        if (checkComma && !this.skip(lexer.TOKEN_COMMA)) {
          this.fail("parseSignature: expected comma after expression", tok.lineno, tok.colno);
        } else {
          var arg = this.parseExpression();
          if (this.skipValue(lexer.TOKEN_OPERATOR, "=")) {
            kwargs.addChild(new nodes.Pair(arg.lineno, arg.colno, arg, this.parseExpression()));
          } else {
            args.addChild(arg);
          }
        }
        checkComma = true;
      }
      if (kwargs.children.length) {
        args.addChild(kwargs);
      }
      return args;
    };
    _proto.parseUntilBlocks = function parseUntilBlocks() {
      var prev = this.breakOnBlocks;
      for (var _len = arguments.length, blockNames = new Array(_len), _key = 0;_key < _len; _key++) {
        blockNames[_key] = arguments[_key];
      }
      this.breakOnBlocks = blockNames;
      var ret = this.parse();
      this.breakOnBlocks = prev;
      return ret;
    };
    _proto.parseNodes = function parseNodes() {
      var tok;
      var buf = [];
      while (tok = this.nextToken()) {
        if (tok.type === lexer.TOKEN_DATA) {
          var data = tok.value;
          var nextToken = this.peekToken();
          var nextVal = nextToken && nextToken.value;
          if (this.dropLeadingWhitespace) {
            data = data.replace(/^\s*/, "");
            this.dropLeadingWhitespace = false;
          }
          if (nextToken && (nextToken.type === lexer.TOKEN_BLOCK_START && nextVal.charAt(nextVal.length - 1) === "-" || nextToken.type === lexer.TOKEN_VARIABLE_START && nextVal.charAt(this.tokens.tags.VARIABLE_START.length) === "-" || nextToken.type === lexer.TOKEN_COMMENT && nextVal.charAt(this.tokens.tags.COMMENT_START.length) === "-")) {
            data = data.replace(/\s*$/, "");
          }
          buf.push(new nodes.Output(tok.lineno, tok.colno, [new nodes.TemplateData(tok.lineno, tok.colno, data)]));
        } else if (tok.type === lexer.TOKEN_BLOCK_START) {
          this.dropLeadingWhitespace = false;
          var n = this.parseStatement();
          if (!n) {
            break;
          }
          buf.push(n);
        } else if (tok.type === lexer.TOKEN_VARIABLE_START) {
          var e = this.parseExpression();
          this.dropLeadingWhitespace = false;
          this.advanceAfterVariableEnd();
          buf.push(new nodes.Output(tok.lineno, tok.colno, [e]));
        } else if (tok.type === lexer.TOKEN_COMMENT) {
          this.dropLeadingWhitespace = tok.value.charAt(tok.value.length - this.tokens.tags.COMMENT_END.length - 1) === "-";
        } else {
          this.fail("Unexpected token at top-level: " + tok.type, tok.lineno, tok.colno);
        }
      }
      return buf;
    };
    _proto.parse = function parse() {
      return new nodes.NodeList(0, 0, this.parseNodes());
    };
    _proto.parseAsRoot = function parseAsRoot() {
      return new nodes.Root(0, 0, this.parseNodes());
    };
    return Parser;
  }(Obj);
  module.exports = {
    parse: function parse(src, extensions, opts) {
      var p = new Parser(lexer.lex(src, opts));
      if (extensions !== undefined) {
        p.extensions = extensions;
      }
      return p.parseAsRoot();
    },
    Parser
  };
});

// node_modules/nunjucks/src/transformer.js
var require_transformer = __commonJS(function(exports, module) {
  var nodes = require_nodes();
  var lib = require_lib();
  var sym = 0;
  function gensym() {
    return "hole_" + sym++;
  }
  function mapCOW(arr, func) {
    var res = null;
    for (var i = 0;i < arr.length; i++) {
      var item = func(arr[i]);
      if (item !== arr[i]) {
        if (!res) {
          res = arr.slice();
        }
        res[i] = item;
      }
    }
    return res || arr;
  }
  function walk(ast, func, depthFirst) {
    if (!(ast instanceof nodes.Node)) {
      return ast;
    }
    if (!depthFirst) {
      var astT = func(ast);
      if (astT && astT !== ast) {
        return astT;
      }
    }
    if (ast instanceof nodes.NodeList) {
      var children = mapCOW(ast.children, function(node) {
        return walk(node, func, depthFirst);
      });
      if (children !== ast.children) {
        ast = new nodes[ast.typename](ast.lineno, ast.colno, children);
      }
    } else if (ast instanceof nodes.CallExtension) {
      var args = walk(ast.args, func, depthFirst);
      var contentArgs = mapCOW(ast.contentArgs, function(node) {
        return walk(node, func, depthFirst);
      });
      if (args !== ast.args || contentArgs !== ast.contentArgs) {
        ast = new nodes[ast.typename](ast.extName, ast.prop, args, contentArgs);
      }
    } else {
      var props = ast.fields.map(function(field) {
        return ast[field];
      });
      var propsT = mapCOW(props, function(prop) {
        return walk(prop, func, depthFirst);
      });
      if (propsT !== props) {
        ast = new nodes[ast.typename](ast.lineno, ast.colno);
        propsT.forEach(function(prop, i) {
          ast[ast.fields[i]] = prop;
        });
      }
    }
    return depthFirst ? func(ast) || ast : ast;
  }
  function depthWalk(ast, func) {
    return walk(ast, func, true);
  }
  function _liftFilters(node, asyncFilters, prop) {
    var children = [];
    var walked = depthWalk(prop ? node[prop] : node, function(descNode) {
      var symbol;
      if (descNode instanceof nodes.Block) {
        return descNode;
      } else if (descNode instanceof nodes.Filter && lib.indexOf(asyncFilters, descNode.name.value) !== -1 || descNode instanceof nodes.CallExtensionAsync) {
        symbol = new nodes.Symbol(descNode.lineno, descNode.colno, gensym());
        children.push(new nodes.FilterAsync(descNode.lineno, descNode.colno, descNode.name, descNode.args, symbol));
      }
      return symbol;
    });
    if (prop) {
      node[prop] = walked;
    } else {
      node = walked;
    }
    if (children.length) {
      children.push(node);
      return new nodes.NodeList(node.lineno, node.colno, children);
    } else {
      return node;
    }
  }
  function liftFilters(ast, asyncFilters) {
    return depthWalk(ast, function(node) {
      if (node instanceof nodes.Output) {
        return _liftFilters(node, asyncFilters);
      } else if (node instanceof nodes.Set) {
        return _liftFilters(node, asyncFilters, "value");
      } else if (node instanceof nodes.For) {
        return _liftFilters(node, asyncFilters, "arr");
      } else if (node instanceof nodes.If) {
        return _liftFilters(node, asyncFilters, "cond");
      } else if (node instanceof nodes.CallExtension) {
        return _liftFilters(node, asyncFilters, "args");
      } else {
        return;
      }
    });
  }
  function liftSuper(ast) {
    return walk(ast, function(blockNode) {
      if (!(blockNode instanceof nodes.Block)) {
        return;
      }
      var hasSuper = false;
      var symbol = gensym();
      blockNode.body = walk(blockNode.body, function(node) {
        if (node instanceof nodes.FunCall && node.name.value === "super") {
          hasSuper = true;
          return new nodes.Symbol(node.lineno, node.colno, symbol);
        }
      });
      if (hasSuper) {
        blockNode.body.children.unshift(new nodes.Super(0, 0, blockNode.name, new nodes.Symbol(0, 0, symbol)));
      }
    });
  }
  function convertStatements(ast) {
    return depthWalk(ast, function(node) {
      if (!(node instanceof nodes.If) && !(node instanceof nodes.For)) {
        return;
      }
      var async = false;
      walk(node, function(child) {
        if (child instanceof nodes.FilterAsync || child instanceof nodes.IfAsync || child instanceof nodes.AsyncEach || child instanceof nodes.AsyncAll || child instanceof nodes.CallExtensionAsync) {
          async = true;
          return child;
        }
        return;
      });
      if (async) {
        if (node instanceof nodes.If) {
          return new nodes.IfAsync(node.lineno, node.colno, node.cond, node.body, node.else_);
        } else if (node instanceof nodes.For && !(node instanceof nodes.AsyncAll)) {
          return new nodes.AsyncEach(node.lineno, node.colno, node.arr, node.name, node.body, node.else_);
        }
      }
      return;
    });
  }
  function cps(ast, asyncFilters) {
    return convertStatements(liftSuper(liftFilters(ast, asyncFilters)));
  }
  function transform(ast, asyncFilters) {
    return cps(ast, asyncFilters || []);
  }
  module.exports = {
    transform
  };
});

// node_modules/nunjucks/src/runtime.js
var require_runtime = __commonJS(function(exports, module) {
  var lib = require_lib();
  var arrayFrom = Array.from;
  var supportsIterators = typeof Symbol === "function" && Symbol.iterator && typeof arrayFrom === "function";
  var Frame = /* @__PURE__ */ function() {
    function Frame(parent, isolateWrites) {
      this.variables = Object.create(null);
      this.parent = parent;
      this.topLevel = false;
      this.isolateWrites = isolateWrites;
    }
    var _proto = Frame.prototype;
    _proto.set = function set(name, val, resolveUp) {
      var parts = name.split(".");
      var obj = this.variables;
      var frame = this;
      if (resolveUp) {
        if (frame = this.resolve(parts[0], true)) {
          frame.set(name, val);
          return;
        }
      }
      for (var i = 0;i < parts.length - 1; i++) {
        var id = parts[i];
        if (!obj[id]) {
          obj[id] = {};
        }
        obj = obj[id];
      }
      obj[parts[parts.length - 1]] = val;
    };
    _proto.get = function get(name) {
      var val = this.variables[name];
      if (val !== undefined) {
        return val;
      }
      return null;
    };
    _proto.lookup = function lookup(name) {
      var p = this.parent;
      var val = this.variables[name];
      if (val !== undefined) {
        return val;
      }
      return p && p.lookup(name);
    };
    _proto.resolve = function resolve(name, forWrite) {
      var p = forWrite && this.isolateWrites ? undefined : this.parent;
      var val = this.variables[name];
      if (val !== undefined) {
        return this;
      }
      return p && p.resolve(name);
    };
    _proto.push = function push(isolateWrites) {
      return new Frame(this, isolateWrites);
    };
    _proto.pop = function pop() {
      return this.parent;
    };
    return Frame;
  }();
  function makeMacro(argNames, kwargNames, func) {
    return function macro() {
      for (var _len = arguments.length, macroArgs = new Array(_len), _key = 0;_key < _len; _key++) {
        macroArgs[_key] = arguments[_key];
      }
      var argCount = numArgs(macroArgs);
      var args;
      var kwargs = getKeywordArgs(macroArgs);
      if (argCount > argNames.length) {
        args = macroArgs.slice(0, argNames.length);
        macroArgs.slice(args.length, argCount).forEach(function(val, i) {
          if (i < kwargNames.length) {
            kwargs[kwargNames[i]] = val;
          }
        });
        args.push(kwargs);
      } else if (argCount < argNames.length) {
        args = macroArgs.slice(0, argCount);
        for (var i = argCount;i < argNames.length; i++) {
          var arg = argNames[i];
          args.push(kwargs[arg]);
          delete kwargs[arg];
        }
        args.push(kwargs);
      } else {
        args = macroArgs;
      }
      return func.apply(this, args);
    };
  }
  function makeKeywordArgs(obj) {
    obj.__keywords = true;
    return obj;
  }
  function isKeywordArgs(obj) {
    return obj && Object.prototype.hasOwnProperty.call(obj, "__keywords");
  }
  function getKeywordArgs(args) {
    var len = args.length;
    if (len) {
      var lastArg = args[len - 1];
      if (isKeywordArgs(lastArg)) {
        return lastArg;
      }
    }
    return {};
  }
  function numArgs(args) {
    var len = args.length;
    if (len === 0) {
      return 0;
    }
    var lastArg = args[len - 1];
    if (isKeywordArgs(lastArg)) {
      return len - 1;
    } else {
      return len;
    }
  }
  function SafeString(val) {
    if (typeof val !== "string") {
      return val;
    }
    this.val = val;
    this.length = val.length;
  }
  SafeString.prototype = Object.create(String.prototype, {
    length: {
      writable: true,
      configurable: true,
      value: 0
    }
  });
  SafeString.prototype.valueOf = function valueOf() {
    return this.val;
  };
  SafeString.prototype.toString = function toString() {
    return this.val;
  };
  function copySafeness(dest, target) {
    if (dest instanceof SafeString) {
      return new SafeString(target);
    }
    return target.toString();
  }
  function markSafe(val) {
    var type = typeof val;
    if (type === "string") {
      return new SafeString(val);
    } else if (type !== "function") {
      return val;
    } else {
      return function wrapSafe(args) {
        var ret = val.apply(this, arguments);
        if (typeof ret === "string") {
          return new SafeString(ret);
        }
        return ret;
      };
    }
  }
  function suppressValue(val, autoescape) {
    val = val !== undefined && val !== null ? val : "";
    if (autoescape && !(val instanceof SafeString)) {
      val = lib.escape(val.toString());
    }
    return val;
  }
  function ensureDefined(val, lineno, colno) {
    if (val === null || val === undefined) {
      throw new lib.TemplateError("attempted to output null or undefined value", lineno + 1, colno + 1);
    }
    return val;
  }
  function memberLookup(obj, val) {
    if (obj === undefined || obj === null) {
      return;
    }
    if (typeof obj[val] === "function") {
      return function() {
        for (var _len2 = arguments.length, args = new Array(_len2), _key2 = 0;_key2 < _len2; _key2++) {
          args[_key2] = arguments[_key2];
        }
        return obj[val].apply(obj, args);
      };
    }
    return obj[val];
  }
  function callWrap(obj, name, context, args) {
    if (!obj) {
      throw new Error("Unable to call `" + name + "`, which is undefined or falsey");
    } else if (typeof obj !== "function") {
      throw new Error("Unable to call `" + name + "`, which is not a function");
    }
    return obj.apply(context, args);
  }
  function contextOrFrameLookup(context, frame, name) {
    var val = frame.lookup(name);
    return val !== undefined ? val : context.lookup(name);
  }
  function handleError(error, lineno, colno) {
    if (error.lineno) {
      return error;
    } else {
      return new lib.TemplateError(error, lineno, colno);
    }
  }
  function asyncEach(arr, dimen, iter, cb) {
    if (lib.isArray(arr)) {
      var len = arr.length;
      lib.asyncIter(arr, function iterCallback(item, i, next) {
        switch (dimen) {
          case 1:
            iter(item, i, len, next);
            break;
          case 2:
            iter(item[0], item[1], i, len, next);
            break;
          case 3:
            iter(item[0], item[1], item[2], i, len, next);
            break;
          default:
            item.push(i, len, next);
            iter.apply(this, item);
        }
      }, cb);
    } else {
      lib.asyncFor(arr, function iterCallback(key, val, i, len, next) {
        iter(key, val, i, len, next);
      }, cb);
    }
  }
  function asyncAll(arr, dimen, func, cb) {
    var finished = 0;
    var len;
    var outputArr;
    function done(i, output) {
      finished++;
      outputArr[i] = output;
      if (finished === len) {
        cb(null, outputArr.join(""));
      }
    }
    if (lib.isArray(arr)) {
      len = arr.length;
      outputArr = new Array(len);
      if (len === 0) {
        cb(null, "");
      } else {
        for (var i = 0;i < arr.length; i++) {
          var item = arr[i];
          switch (dimen) {
            case 1:
              func(item, i, len, done);
              break;
            case 2:
              func(item[0], item[1], i, len, done);
              break;
            case 3:
              func(item[0], item[1], item[2], i, len, done);
              break;
            default:
              item.push(i, len, done);
              func.apply(this, item);
          }
        }
      }
    } else {
      var keys = lib.keys(arr || {});
      len = keys.length;
      outputArr = new Array(len);
      if (len === 0) {
        cb(null, "");
      } else {
        for (var _i = 0;_i < keys.length; _i++) {
          var k = keys[_i];
          func(k, arr[k], _i, len, done);
        }
      }
    }
  }
  function fromIterator(arr) {
    if (typeof arr !== "object" || arr === null || lib.isArray(arr)) {
      return arr;
    } else if (supportsIterators && Symbol.iterator in arr) {
      return arrayFrom(arr);
    } else {
      return arr;
    }
  }
  module.exports = {
    Frame,
    makeMacro,
    makeKeywordArgs,
    numArgs,
    suppressValue,
    ensureDefined,
    memberLookup,
    contextOrFrameLookup,
    callWrap,
    handleError,
    isArray: lib.isArray,
    keys: lib.keys,
    SafeString,
    copySafeness,
    markSafe,
    asyncEach,
    asyncAll,
    inOperator: lib.inOperator,
    fromIterator
  };
});

// node_modules/nunjucks/src/compiler.js
var require_compiler = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var parser = require_parser();
  var transformer = require_transformer();
  var nodes = require_nodes();
  var _require = require_lib();
  var TemplateError = _require.TemplateError;
  var _require2 = require_runtime();
  var Frame = _require2.Frame;
  var _require3 = require_object();
  var Obj = _require3.Obj;
  var compareOps = {
    "==": "==",
    "===": "===",
    "!=": "!=",
    "!==": "!==",
    "<": "<",
    ">": ">",
    "<=": "<=",
    ">=": ">="
  };
  var Compiler = /* @__PURE__ */ function(_Obj) {
    _inheritsLoose(Compiler, _Obj);
    function Compiler() {
      return _Obj.apply(this, arguments) || this;
    }
    var _proto = Compiler.prototype;
    _proto.init = function init(templateName, throwOnUndefined) {
      this.templateName = templateName;
      this.codebuf = [];
      this.lastId = 0;
      this.buffer = null;
      this.bufferStack = [];
      this._scopeClosers = "";
      this.inBlock = false;
      this.throwOnUndefined = throwOnUndefined;
    };
    _proto.fail = function fail(msg, lineno, colno) {
      if (lineno !== undefined) {
        lineno += 1;
      }
      if (colno !== undefined) {
        colno += 1;
      }
      throw new TemplateError(msg, lineno, colno);
    };
    _proto._pushBuffer = function _pushBuffer() {
      var id = this._tmpid();
      this.bufferStack.push(this.buffer);
      this.buffer = id;
      this._emit("var " + this.buffer + ' = "";');
      return id;
    };
    _proto._popBuffer = function _popBuffer() {
      this.buffer = this.bufferStack.pop();
    };
    _proto._emit = function _emit(code) {
      this.codebuf.push(code);
    };
    _proto._emitLine = function _emitLine(code) {
      this._emit(code + `
`);
    };
    _proto._emitLines = function _emitLines() {
      var _this = this;
      for (var _len = arguments.length, lines = new Array(_len), _key = 0;_key < _len; _key++) {
        lines[_key] = arguments[_key];
      }
      lines.forEach(function(line) {
        return _this._emitLine(line);
      });
    };
    _proto._emitFuncBegin = function _emitFuncBegin(node, name) {
      this.buffer = "output";
      this._scopeClosers = "";
      this._emitLine("function " + name + "(env, context, frame, runtime, cb) {");
      this._emitLine("var lineno = " + node.lineno + ";");
      this._emitLine("var colno = " + node.colno + ";");
      this._emitLine("var " + this.buffer + ' = "";');
      this._emitLine("try {");
    };
    _proto._emitFuncEnd = function _emitFuncEnd(noReturn) {
      if (!noReturn) {
        this._emitLine("cb(null, " + this.buffer + ");");
      }
      this._closeScopeLevels();
      this._emitLine("} catch (e) {");
      this._emitLine("  cb(runtime.handleError(e, lineno, colno));");
      this._emitLine("}");
      this._emitLine("}");
      this.buffer = null;
    };
    _proto._addScopeLevel = function _addScopeLevel() {
      this._scopeClosers += "})";
    };
    _proto._closeScopeLevels = function _closeScopeLevels() {
      this._emitLine(this._scopeClosers + ";");
      this._scopeClosers = "";
    };
    _proto._withScopedSyntax = function _withScopedSyntax(func) {
      var _scopeClosers = this._scopeClosers;
      this._scopeClosers = "";
      func.call(this);
      this._closeScopeLevels();
      this._scopeClosers = _scopeClosers;
    };
    _proto._makeCallback = function _makeCallback(res) {
      var err = this._tmpid();
      return "function(" + err + (res ? "," + res : "") + `) {
` + "if(" + err + ") { cb(" + err + "); return; }";
    };
    _proto._tmpid = function _tmpid() {
      this.lastId++;
      return "t_" + this.lastId;
    };
    _proto._templateName = function _templateName() {
      return this.templateName == null ? "undefined" : JSON.stringify(this.templateName);
    };
    _proto._compileChildren = function _compileChildren(node, frame) {
      var _this2 = this;
      node.children.forEach(function(child) {
        _this2.compile(child, frame);
      });
    };
    _proto._compileAggregate = function _compileAggregate(node, frame, startChar, endChar) {
      var _this3 = this;
      if (startChar) {
        this._emit(startChar);
      }
      node.children.forEach(function(child, i) {
        if (i > 0) {
          _this3._emit(",");
        }
        _this3.compile(child, frame);
      });
      if (endChar) {
        this._emit(endChar);
      }
    };
    _proto._compileExpression = function _compileExpression(node, frame) {
      this.assertType(node, nodes.Literal, nodes.Symbol, nodes.Group, nodes.Array, nodes.Dict, nodes.FunCall, nodes.Caller, nodes.Filter, nodes.LookupVal, nodes.Compare, nodes.InlineIf, nodes.In, nodes.Is, nodes.And, nodes.Or, nodes.Not, nodes.Add, nodes.Concat, nodes.Sub, nodes.Mul, nodes.Div, nodes.FloorDiv, nodes.Mod, nodes.Pow, nodes.Neg, nodes.Pos, nodes.Compare, nodes.NodeList);
      this.compile(node, frame);
    };
    _proto.assertType = function assertType(node) {
      for (var _len2 = arguments.length, types = new Array(_len2 > 1 ? _len2 - 1 : 0), _key2 = 1;_key2 < _len2; _key2++) {
        types[_key2 - 1] = arguments[_key2];
      }
      if (!types.some(function(t) {
        return node instanceof t;
      })) {
        this.fail("assertType: invalid type: " + node.typename, node.lineno, node.colno);
      }
    };
    _proto.compileCallExtension = function compileCallExtension(node, frame, async) {
      var _this4 = this;
      var args = node.args;
      var contentArgs = node.contentArgs;
      var autoescape = typeof node.autoescape === "boolean" ? node.autoescape : true;
      if (!async) {
        this._emit(this.buffer + " += runtime.suppressValue(");
      }
      this._emit('env.getExtension("' + node.extName + '")["' + node.prop + '"](');
      this._emit("context");
      if (args || contentArgs) {
        this._emit(",");
      }
      if (args) {
        if (!(args instanceof nodes.NodeList)) {
          this.fail("compileCallExtension: arguments must be a NodeList, " + "use `parser.parseSignature`");
        }
        args.children.forEach(function(arg, i) {
          _this4._compileExpression(arg, frame);
          if (i !== args.children.length - 1 || contentArgs.length) {
            _this4._emit(",");
          }
        });
      }
      if (contentArgs.length) {
        contentArgs.forEach(function(arg, i) {
          if (i > 0) {
            _this4._emit(",");
          }
          if (arg) {
            _this4._emitLine("function(cb) {");
            _this4._emitLine("if(!cb) { cb = function(err) { if(err) { throw err; }}}");
            var id = _this4._pushBuffer();
            _this4._withScopedSyntax(function() {
              _this4.compile(arg, frame);
              _this4._emitLine("cb(null, " + id + ");");
            });
            _this4._popBuffer();
            _this4._emitLine("return " + id + ";");
            _this4._emitLine("}");
          } else {
            _this4._emit("null");
          }
        });
      }
      if (async) {
        var res = this._tmpid();
        this._emitLine(", " + this._makeCallback(res));
        this._emitLine(this.buffer + " += runtime.suppressValue(" + res + ", " + autoescape + " && env.opts.autoescape);");
        this._addScopeLevel();
      } else {
        this._emit(")");
        this._emit(", " + autoescape + ` && env.opts.autoescape);
`);
      }
    };
    _proto.compileCallExtensionAsync = function compileCallExtensionAsync(node, frame) {
      this.compileCallExtension(node, frame, true);
    };
    _proto.compileNodeList = function compileNodeList(node, frame) {
      this._compileChildren(node, frame);
    };
    _proto.compileLiteral = function compileLiteral(node) {
      if (typeof node.value === "string") {
        var val = node.value.replace(/\\/g, "\\\\");
        val = val.replace(/"/g, "\\\"");
        val = val.replace(/\n/g, "\\n");
        val = val.replace(/\r/g, "\\r");
        val = val.replace(/\t/g, "\\t");
        val = val.replace(/\u2028/g, "\\u2028");
        this._emit('"' + val + '"');
      } else if (node.value === null) {
        this._emit("null");
      } else {
        this._emit(node.value.toString());
      }
    };
    _proto.compileSymbol = function compileSymbol(node, frame) {
      var name = node.value;
      var v = frame.lookup(name);
      if (v) {
        this._emit(v);
      } else {
        this._emit("runtime.contextOrFrameLookup(" + 'context, frame, "' + name + '")');
      }
    };
    _proto.compileGroup = function compileGroup(node, frame) {
      this._compileAggregate(node, frame, "(", ")");
    };
    _proto.compileArray = function compileArray(node, frame) {
      this._compileAggregate(node, frame, "[", "]");
    };
    _proto.compileDict = function compileDict(node, frame) {
      this._compileAggregate(node, frame, "{", "}");
    };
    _proto.compilePair = function compilePair(node, frame) {
      var key = node.key;
      var val = node.value;
      if (key instanceof nodes.Symbol) {
        key = new nodes.Literal(key.lineno, key.colno, key.value);
      } else if (!(key instanceof nodes.Literal && typeof key.value === "string")) {
        this.fail("compilePair: Dict keys must be strings or names", key.lineno, key.colno);
      }
      this.compile(key, frame);
      this._emit(": ");
      this._compileExpression(val, frame);
    };
    _proto.compileInlineIf = function compileInlineIf(node, frame) {
      this._emit("(");
      this.compile(node.cond, frame);
      this._emit("?");
      this.compile(node.body, frame);
      this._emit(":");
      if (node.else_ !== null) {
        this.compile(node.else_, frame);
      } else {
        this._emit('""');
      }
      this._emit(")");
    };
    _proto.compileIn = function compileIn(node, frame) {
      this._emit("runtime.inOperator(");
      this.compile(node.left, frame);
      this._emit(",");
      this.compile(node.right, frame);
      this._emit(")");
    };
    _proto.compileIs = function compileIs(node, frame) {
      var right = node.right.name ? node.right.name.value : node.right.value;
      this._emit('env.getTest("' + right + '").call(context, ');
      this.compile(node.left, frame);
      if (node.right.args) {
        this._emit(",");
        this.compile(node.right.args, frame);
      }
      this._emit(") === true");
    };
    _proto._binOpEmitter = function _binOpEmitter(node, frame, str) {
      this.compile(node.left, frame);
      this._emit(str);
      this.compile(node.right, frame);
    };
    _proto.compileOr = function compileOr(node, frame) {
      return this._binOpEmitter(node, frame, " || ");
    };
    _proto.compileAnd = function compileAnd(node, frame) {
      return this._binOpEmitter(node, frame, " && ");
    };
    _proto.compileAdd = function compileAdd(node, frame) {
      return this._binOpEmitter(node, frame, " + ");
    };
    _proto.compileConcat = function compileConcat(node, frame) {
      return this._binOpEmitter(node, frame, ' + "" + ');
    };
    _proto.compileSub = function compileSub(node, frame) {
      return this._binOpEmitter(node, frame, " - ");
    };
    _proto.compileMul = function compileMul(node, frame) {
      return this._binOpEmitter(node, frame, " * ");
    };
    _proto.compileDiv = function compileDiv(node, frame) {
      return this._binOpEmitter(node, frame, " / ");
    };
    _proto.compileMod = function compileMod(node, frame) {
      return this._binOpEmitter(node, frame, " % ");
    };
    _proto.compileNot = function compileNot(node, frame) {
      this._emit("!");
      this.compile(node.target, frame);
    };
    _proto.compileFloorDiv = function compileFloorDiv(node, frame) {
      this._emit("Math.floor(");
      this.compile(node.left, frame);
      this._emit(" / ");
      this.compile(node.right, frame);
      this._emit(")");
    };
    _proto.compilePow = function compilePow(node, frame) {
      this._emit("Math.pow(");
      this.compile(node.left, frame);
      this._emit(", ");
      this.compile(node.right, frame);
      this._emit(")");
    };
    _proto.compileNeg = function compileNeg(node, frame) {
      this._emit("-");
      this.compile(node.target, frame);
    };
    _proto.compilePos = function compilePos(node, frame) {
      this._emit("+");
      this.compile(node.target, frame);
    };
    _proto.compileCompare = function compileCompare(node, frame) {
      var _this5 = this;
      this.compile(node.expr, frame);
      node.ops.forEach(function(op) {
        _this5._emit(" " + compareOps[op.type] + " ");
        _this5.compile(op.expr, frame);
      });
    };
    _proto.compileLookupVal = function compileLookupVal(node, frame) {
      this._emit("runtime.memberLookup((");
      this._compileExpression(node.target, frame);
      this._emit("),");
      this._compileExpression(node.val, frame);
      this._emit(")");
    };
    _proto._getNodeName = function _getNodeName(node) {
      switch (node.typename) {
        case "Symbol":
          return node.value;
        case "FunCall":
          return "the return value of (" + this._getNodeName(node.name) + ")";
        case "LookupVal":
          return this._getNodeName(node.target) + '["' + this._getNodeName(node.val) + '"]';
        case "Literal":
          return node.value.toString();
        default:
          return "--expression--";
      }
    };
    _proto.compileFunCall = function compileFunCall(node, frame) {
      this._emit("(lineno = " + node.lineno + ", colno = " + node.colno + ", ");
      this._emit("runtime.callWrap(");
      this._compileExpression(node.name, frame);
      this._emit(', "' + this._getNodeName(node.name).replace(/"/g, "\\\"") + '", context, ');
      this._compileAggregate(node.args, frame, "[", "])");
      this._emit(")");
    };
    _proto.compileFilter = function compileFilter(node, frame) {
      var name = node.name;
      this.assertType(name, nodes.Symbol);
      this._emit('env.getFilter("' + name.value + '").call(context, ');
      this._compileAggregate(node.args, frame);
      this._emit(")");
    };
    _proto.compileFilterAsync = function compileFilterAsync(node, frame) {
      var name = node.name;
      var symbol = node.symbol.value;
      this.assertType(name, nodes.Symbol);
      frame.set(symbol, symbol);
      this._emit('env.getFilter("' + name.value + '").call(context, ');
      this._compileAggregate(node.args, frame);
      this._emitLine(", " + this._makeCallback(symbol));
      this._addScopeLevel();
    };
    _proto.compileKeywordArgs = function compileKeywordArgs(node, frame) {
      this._emit("runtime.makeKeywordArgs(");
      this.compileDict(node, frame);
      this._emit(")");
    };
    _proto.compileSet = function compileSet(node, frame) {
      var _this6 = this;
      var ids = [];
      node.targets.forEach(function(target) {
        var name = target.value;
        var id = frame.lookup(name);
        if (id === null || id === undefined) {
          id = _this6._tmpid();
          _this6._emitLine("var " + id + ";");
        }
        ids.push(id);
      });
      if (node.value) {
        this._emit(ids.join(" = ") + " = ");
        this._compileExpression(node.value, frame);
        this._emitLine(";");
      } else {
        this._emit(ids.join(" = ") + " = ");
        this.compile(node.body, frame);
        this._emitLine(";");
      }
      node.targets.forEach(function(target, i) {
        var id = ids[i];
        var name = target.value;
        _this6._emitLine('frame.set("' + name + '", ' + id + ", true);");
        _this6._emitLine("if(frame.topLevel) {");
        _this6._emitLine('context.setVariable("' + name + '", ' + id + ");");
        _this6._emitLine("}");
        if (name.charAt(0) !== "_") {
          _this6._emitLine("if(frame.topLevel) {");
          _this6._emitLine('context.addExport("' + name + '", ' + id + ");");
          _this6._emitLine("}");
        }
      });
    };
    _proto.compileSwitch = function compileSwitch(node, frame) {
      var _this7 = this;
      this._emit("switch (");
      this.compile(node.expr, frame);
      this._emit(") {");
      node.cases.forEach(function(c, i) {
        _this7._emit("case ");
        _this7.compile(c.cond, frame);
        _this7._emit(": ");
        _this7.compile(c.body, frame);
        if (c.body.children.length) {
          _this7._emitLine("break;");
        }
      });
      if (node.default) {
        this._emit("default:");
        this.compile(node.default, frame);
      }
      this._emit("}");
    };
    _proto.compileIf = function compileIf(node, frame, async) {
      var _this8 = this;
      this._emit("if(");
      this._compileExpression(node.cond, frame);
      this._emitLine(") {");
      this._withScopedSyntax(function() {
        _this8.compile(node.body, frame);
        if (async) {
          _this8._emit("cb()");
        }
      });
      if (node.else_) {
        this._emitLine(`}
else {`);
        this._withScopedSyntax(function() {
          _this8.compile(node.else_, frame);
          if (async) {
            _this8._emit("cb()");
          }
        });
      } else if (async) {
        this._emitLine(`}
else {`);
        this._emit("cb()");
      }
      this._emitLine("}");
    };
    _proto.compileIfAsync = function compileIfAsync(node, frame) {
      this._emit("(function(cb) {");
      this.compileIf(node, frame, true);
      this._emit("})(" + this._makeCallback());
      this._addScopeLevel();
    };
    _proto._emitLoopBindings = function _emitLoopBindings(node, arr, i, len) {
      var _this9 = this;
      var bindings = [{
        name: "index",
        val: i + " + 1"
      }, {
        name: "index0",
        val: i
      }, {
        name: "revindex",
        val: len + " - " + i
      }, {
        name: "revindex0",
        val: len + " - " + i + " - 1"
      }, {
        name: "first",
        val: i + " === 0"
      }, {
        name: "last",
        val: i + " === " + len + " - 1"
      }, {
        name: "length",
        val: len
      }];
      bindings.forEach(function(b) {
        _this9._emitLine('frame.set("loop.' + b.name + '", ' + b.val + ");");
      });
    };
    _proto.compileFor = function compileFor(node, frame) {
      var _this10 = this;
      var i = this._tmpid();
      var len = this._tmpid();
      var arr = this._tmpid();
      frame = frame.push();
      this._emitLine("frame = frame.push();");
      this._emit("var " + arr + " = ");
      this._compileExpression(node.arr, frame);
      this._emitLine(";");
      this._emit("if(" + arr + ") {");
      this._emitLine(arr + " = runtime.fromIterator(" + arr + ");");
      if (node.name instanceof nodes.Array) {
        this._emitLine("var " + i + ";");
        this._emitLine("if(runtime.isArray(" + arr + ")) {");
        this._emitLine("var " + len + " = " + arr + ".length;");
        this._emitLine("for(" + i + "=0; " + i + " < " + arr + ".length; " + i + "++) {");
        node.name.children.forEach(function(child, u) {
          var tid = _this10._tmpid();
          _this10._emitLine("var " + tid + " = " + arr + "[" + i + "][" + u + "];");
          _this10._emitLine('frame.set("' + child + '", ' + arr + "[" + i + "][" + u + "]);");
          frame.set(node.name.children[u].value, tid);
        });
        this._emitLoopBindings(node, arr, i, len);
        this._withScopedSyntax(function() {
          _this10.compile(node.body, frame);
        });
        this._emitLine("}");
        this._emitLine("} else {");
        var _node$name$children = node.name.children, key = _node$name$children[0], val = _node$name$children[1];
        var k = this._tmpid();
        var v = this._tmpid();
        frame.set(key.value, k);
        frame.set(val.value, v);
        this._emitLine(i + " = -1;");
        this._emitLine("var " + len + " = runtime.keys(" + arr + ").length;");
        this._emitLine("for(var " + k + " in " + arr + ") {");
        this._emitLine(i + "++;");
        this._emitLine("var " + v + " = " + arr + "[" + k + "];");
        this._emitLine('frame.set("' + key.value + '", ' + k + ");");
        this._emitLine('frame.set("' + val.value + '", ' + v + ");");
        this._emitLoopBindings(node, arr, i, len);
        this._withScopedSyntax(function() {
          _this10.compile(node.body, frame);
        });
        this._emitLine("}");
        this._emitLine("}");
      } else {
        var _v = this._tmpid();
        frame.set(node.name.value, _v);
        this._emitLine("var " + len + " = " + arr + ".length;");
        this._emitLine("for(var " + i + "=0; " + i + " < " + arr + ".length; " + i + "++) {");
        this._emitLine("var " + _v + " = " + arr + "[" + i + "];");
        this._emitLine('frame.set("' + node.name.value + '", ' + _v + ");");
        this._emitLoopBindings(node, arr, i, len);
        this._withScopedSyntax(function() {
          _this10.compile(node.body, frame);
        });
        this._emitLine("}");
      }
      this._emitLine("}");
      if (node.else_) {
        this._emitLine("if (!" + len + ") {");
        this.compile(node.else_, frame);
        this._emitLine("}");
      }
      this._emitLine("frame = frame.pop();");
    };
    _proto._compileAsyncLoop = function _compileAsyncLoop(node, frame, parallel) {
      var _this11 = this;
      var i = this._tmpid();
      var len = this._tmpid();
      var arr = this._tmpid();
      var asyncMethod = parallel ? "asyncAll" : "asyncEach";
      frame = frame.push();
      this._emitLine("frame = frame.push();");
      this._emit("var " + arr + " = runtime.fromIterator(");
      this._compileExpression(node.arr, frame);
      this._emitLine(");");
      if (node.name instanceof nodes.Array) {
        var arrayLen = node.name.children.length;
        this._emit("runtime." + asyncMethod + "(" + arr + ", " + arrayLen + ", function(");
        node.name.children.forEach(function(name) {
          _this11._emit(name.value + ",");
        });
        this._emit(i + "," + len + ",next) {");
        node.name.children.forEach(function(name) {
          var id = name.value;
          frame.set(id, id);
          _this11._emitLine('frame.set("' + id + '", ' + id + ");");
        });
      } else {
        var id = node.name.value;
        this._emitLine("runtime." + asyncMethod + "(" + arr + ", 1, function(" + id + ", " + i + ", " + len + ",next) {");
        this._emitLine('frame.set("' + id + '", ' + id + ");");
        frame.set(id, id);
      }
      this._emitLoopBindings(node, arr, i, len);
      this._withScopedSyntax(function() {
        var buf;
        if (parallel) {
          buf = _this11._pushBuffer();
        }
        _this11.compile(node.body, frame);
        _this11._emitLine("next(" + i + (buf ? "," + buf : "") + ");");
        if (parallel) {
          _this11._popBuffer();
        }
      });
      var output = this._tmpid();
      this._emitLine("}, " + this._makeCallback(output));
      this._addScopeLevel();
      if (parallel) {
        this._emitLine(this.buffer + " += " + output + ";");
      }
      if (node.else_) {
        this._emitLine("if (!" + arr + ".length) {");
        this.compile(node.else_, frame);
        this._emitLine("}");
      }
      this._emitLine("frame = frame.pop();");
    };
    _proto.compileAsyncEach = function compileAsyncEach(node, frame) {
      this._compileAsyncLoop(node, frame);
    };
    _proto.compileAsyncAll = function compileAsyncAll(node, frame) {
      this._compileAsyncLoop(node, frame, true);
    };
    _proto._compileMacro = function _compileMacro(node, frame) {
      var _this12 = this;
      var args = [];
      var kwargs = null;
      var funcId = "macro_" + this._tmpid();
      var keepFrame = frame !== undefined;
      node.args.children.forEach(function(arg, i) {
        if (i === node.args.children.length - 1 && arg instanceof nodes.Dict) {
          kwargs = arg;
        } else {
          _this12.assertType(arg, nodes.Symbol);
          args.push(arg);
        }
      });
      var realNames = [].concat(args.map(function(n) {
        return "l_" + n.value;
      }), ["kwargs"]);
      var argNames = args.map(function(n) {
        return '"' + n.value + '"';
      });
      var kwargNames = (kwargs && kwargs.children || []).map(function(n) {
        return '"' + n.key.value + '"';
      });
      var currFrame;
      if (keepFrame) {
        currFrame = frame.push(true);
      } else {
        currFrame = new Frame;
      }
      this._emitLines("var " + funcId + " = runtime.makeMacro(", "[" + argNames.join(", ") + "], ", "[" + kwargNames.join(", ") + "], ", "function (" + realNames.join(", ") + ") {", "var callerFrame = frame;", "frame = " + (keepFrame ? "frame.push(true);" : "new runtime.Frame();"), "kwargs = kwargs || {};", 'if (Object.prototype.hasOwnProperty.call(kwargs, "caller")) {', 'frame.set("caller", kwargs.caller); }');
      args.forEach(function(arg) {
        _this12._emitLine('frame.set("' + arg.value + '", l_' + arg.value + ");");
        currFrame.set(arg.value, "l_" + arg.value);
      });
      if (kwargs) {
        kwargs.children.forEach(function(pair) {
          var name = pair.key.value;
          _this12._emit('frame.set("' + name + '", ');
          _this12._emit('Object.prototype.hasOwnProperty.call(kwargs, "' + name + '")');
          _this12._emit(' ? kwargs["' + name + '"] : ');
          _this12._compileExpression(pair.value, currFrame);
          _this12._emit(");");
        });
      }
      var bufferId = this._pushBuffer();
      this._withScopedSyntax(function() {
        _this12.compile(node.body, currFrame);
      });
      this._emitLine("frame = " + (keepFrame ? "frame.pop();" : "callerFrame;"));
      this._emitLine("return new runtime.SafeString(" + bufferId + ");");
      this._emitLine("});");
      this._popBuffer();
      return funcId;
    };
    _proto.compileMacro = function compileMacro(node, frame) {
      var funcId = this._compileMacro(node);
      var name = node.name.value;
      frame.set(name, funcId);
      if (frame.parent) {
        this._emitLine('frame.set("' + name + '", ' + funcId + ");");
      } else {
        if (node.name.value.charAt(0) !== "_") {
          this._emitLine('context.addExport("' + name + '");');
        }
        this._emitLine('context.setVariable("' + name + '", ' + funcId + ");");
      }
    };
    _proto.compileCaller = function compileCaller(node, frame) {
      this._emit("(function (){");
      var funcId = this._compileMacro(node, frame);
      this._emit("return " + funcId + ";})()");
    };
    _proto._compileGetTemplate = function _compileGetTemplate(node, frame, eagerCompile, ignoreMissing) {
      var parentTemplateId = this._tmpid();
      var parentName = this._templateName();
      var cb = this._makeCallback(parentTemplateId);
      var eagerCompileArg = eagerCompile ? "true" : "false";
      var ignoreMissingArg = ignoreMissing ? "true" : "false";
      this._emit("env.getTemplate(");
      this._compileExpression(node.template, frame);
      this._emitLine(", " + eagerCompileArg + ", " + parentName + ", " + ignoreMissingArg + ", " + cb);
      return parentTemplateId;
    };
    _proto.compileImport = function compileImport(node, frame) {
      var target = node.target.value;
      var id = this._compileGetTemplate(node, frame, false, false);
      this._addScopeLevel();
      this._emitLine(id + ".getExported(" + (node.withContext ? "context.getVariables(), frame, " : "") + this._makeCallback(id));
      this._addScopeLevel();
      frame.set(target, id);
      if (frame.parent) {
        this._emitLine('frame.set("' + target + '", ' + id + ");");
      } else {
        this._emitLine('context.setVariable("' + target + '", ' + id + ");");
      }
    };
    _proto.compileFromImport = function compileFromImport(node, frame) {
      var _this13 = this;
      var importedId = this._compileGetTemplate(node, frame, false, false);
      this._addScopeLevel();
      this._emitLine(importedId + ".getExported(" + (node.withContext ? "context.getVariables(), frame, " : "") + this._makeCallback(importedId));
      this._addScopeLevel();
      node.names.children.forEach(function(nameNode) {
        var name;
        var alias;
        var id = _this13._tmpid();
        if (nameNode instanceof nodes.Pair) {
          name = nameNode.key.value;
          alias = nameNode.value.value;
        } else {
          name = nameNode.value;
          alias = name;
        }
        _this13._emitLine("if(Object.prototype.hasOwnProperty.call(" + importedId + ', "' + name + '")) {');
        _this13._emitLine("var " + id + " = " + importedId + "." + name + ";");
        _this13._emitLine("} else {");
        _this13._emitLine(`cb(new Error("cannot import '` + name + `'")); return;`);
        _this13._emitLine("}");
        frame.set(alias, id);
        if (frame.parent) {
          _this13._emitLine('frame.set("' + alias + '", ' + id + ");");
        } else {
          _this13._emitLine('context.setVariable("' + alias + '", ' + id + ");");
        }
      });
    };
    _proto.compileBlock = function compileBlock(node) {
      var id = this._tmpid();
      if (!this.inBlock) {
        this._emit('(parentTemplate ? function(e, c, f, r, cb) { cb(""); } : ');
      }
      this._emit('context.getBlock("' + node.name.value + '")');
      if (!this.inBlock) {
        this._emit(")");
      }
      this._emitLine("(env, context, frame, runtime, " + this._makeCallback(id));
      this._emitLine(this.buffer + " += " + id + ";");
      this._addScopeLevel();
    };
    _proto.compileSuper = function compileSuper(node, frame) {
      var name = node.blockName.value;
      var id = node.symbol.value;
      var cb = this._makeCallback(id);
      this._emitLine('context.getSuper(env, "' + name + '", b_' + name + ", frame, runtime, " + cb);
      this._emitLine(id + " = runtime.markSafe(" + id + ");");
      this._addScopeLevel();
      frame.set(id, id);
    };
    _proto.compileExtends = function compileExtends(node, frame) {
      var k = this._tmpid();
      var parentTemplateId = this._compileGetTemplate(node, frame, true, false);
      this._emitLine("parentTemplate = " + parentTemplateId);
      this._emitLine("for(var " + k + " in parentTemplate.blocks) {");
      this._emitLine("context.addBlock(" + k + ", parentTemplate.blocks[" + k + "]);");
      this._emitLine("}");
      this._addScopeLevel();
    };
    _proto.compileInclude = function compileInclude(node, frame) {
      this._emitLine("var tasks = [];");
      this._emitLine("tasks.push(");
      this._emitLine("function(callback) {");
      var id = this._compileGetTemplate(node, frame, false, node.ignoreMissing);
      this._emitLine("callback(null," + id + ");});");
      this._emitLine("});");
      var id2 = this._tmpid();
      this._emitLine("tasks.push(");
      this._emitLine("function(template, callback){");
      this._emitLine("template.render(context.getVariables(), frame, " + this._makeCallback(id2));
      this._emitLine("callback(null," + id2 + ");});");
      this._emitLine("});");
      this._emitLine("tasks.push(");
      this._emitLine("function(result, callback){");
      this._emitLine(this.buffer + " += result;");
      this._emitLine("callback(null);");
      this._emitLine("});");
      this._emitLine("env.waterfall(tasks, function(){");
      this._addScopeLevel();
    };
    _proto.compileTemplateData = function compileTemplateData(node, frame) {
      this.compileLiteral(node, frame);
    };
    _proto.compileCapture = function compileCapture(node, frame) {
      var _this14 = this;
      var buffer = this.buffer;
      this.buffer = "output";
      this._emitLine("(function() {");
      this._emitLine('var output = "";');
      this._withScopedSyntax(function() {
        _this14.compile(node.body, frame);
      });
      this._emitLine("return output;");
      this._emitLine("})()");
      this.buffer = buffer;
    };
    _proto.compileOutput = function compileOutput(node, frame) {
      var _this15 = this;
      var children = node.children;
      children.forEach(function(child) {
        if (child instanceof nodes.TemplateData) {
          if (child.value) {
            _this15._emit(_this15.buffer + " += ");
            _this15.compileLiteral(child, frame);
            _this15._emitLine(";");
          }
        } else {
          _this15._emit(_this15.buffer + " += runtime.suppressValue(");
          if (_this15.throwOnUndefined) {
            _this15._emit("runtime.ensureDefined(");
          }
          _this15.compile(child, frame);
          if (_this15.throwOnUndefined) {
            _this15._emit("," + node.lineno + "," + node.colno + ")");
          }
          _this15._emit(`, env.opts.autoescape);
`);
        }
      });
    };
    _proto.compileRoot = function compileRoot(node, frame) {
      var _this16 = this;
      if (frame) {
        this.fail("compileRoot: root node can't have frame");
      }
      frame = new Frame;
      this._emitFuncBegin(node, "root");
      this._emitLine("var parentTemplate = null;");
      this._compileChildren(node, frame);
      this._emitLine("if(parentTemplate) {");
      this._emitLine("parentTemplate.rootRenderFunc(env, context, frame, runtime, cb);");
      this._emitLine("} else {");
      this._emitLine("cb(null, " + this.buffer + ");");
      this._emitLine("}");
      this._emitFuncEnd(true);
      this.inBlock = true;
      var blockNames = [];
      var blocks = node.findAll(nodes.Block);
      blocks.forEach(function(block, i) {
        var name = block.name.value;
        if (blockNames.indexOf(name) !== -1) {
          throw new Error('Block "' + name + '" defined more than once.');
        }
        blockNames.push(name);
        _this16._emitFuncBegin(block, "b_" + name);
        var tmpFrame = new Frame;
        _this16._emitLine("var frame = frame.push(true);");
        _this16.compile(block.body, tmpFrame);
        _this16._emitFuncEnd();
      });
      this._emitLine("return {");
      blocks.forEach(function(block, i) {
        var blockName = "b_" + block.name.value;
        _this16._emitLine(blockName + ": " + blockName + ",");
      });
      this._emitLine(`root: root
};`);
    };
    _proto.compile = function compile(node, frame) {
      var _compile = this["compile" + node.typename];
      if (_compile) {
        _compile.call(this, node, frame);
      } else {
        this.fail("compile: Cannot compile node: " + node.typename, node.lineno, node.colno);
      }
    };
    _proto.getCode = function getCode() {
      return this.codebuf.join("");
    };
    return Compiler;
  }(Obj);
  module.exports = {
    compile: function compile(src, asyncFilters, extensions, name, opts) {
      if (opts === undefined) {
        opts = {};
      }
      var c = new Compiler(name, opts.throwOnUndefined);
      var preprocessors = (extensions || []).map(function(ext) {
        return ext.preprocess;
      }).filter(function(f) {
        return !!f;
      });
      var processedSrc = preprocessors.reduce(function(s, processor) {
        return processor(s);
      }, src);
      c.compile(transformer.transform(parser.parse(processedSrc, extensions, opts), asyncFilters, name));
      return c.getCode();
    },
    Compiler
  };
});

// node_modules/nunjucks/src/filters.js
var require_filters = __commonJS(function(exports, module) {
  var lib = require_lib();
  var r = require_runtime();
  var _exports = module.exports = {};
  function normalize(value, defaultValue) {
    if (value === null || value === undefined || value === false) {
      return defaultValue;
    }
    return value;
  }
  _exports.abs = Math.abs;
  function isNaN(num) {
    return num !== num;
  }
  function batch(arr, linecount, fillWith) {
    var i;
    var res = [];
    var tmp = [];
    for (i = 0;i < arr.length; i++) {
      if (i % linecount === 0 && tmp.length) {
        res.push(tmp);
        tmp = [];
      }
      tmp.push(arr[i]);
    }
    if (tmp.length) {
      if (fillWith) {
        for (i = tmp.length;i < linecount; i++) {
          tmp.push(fillWith);
        }
      }
      res.push(tmp);
    }
    return res;
  }
  _exports.batch = batch;
  function capitalize(str) {
    str = normalize(str, "");
    var ret = str.toLowerCase();
    return r.copySafeness(str, ret.charAt(0).toUpperCase() + ret.slice(1));
  }
  _exports.capitalize = capitalize;
  function center(str, width) {
    str = normalize(str, "");
    width = width || 80;
    if (str.length >= width) {
      return str;
    }
    var spaces = width - str.length;
    var pre = lib.repeat(" ", spaces / 2 - spaces % 2);
    var post = lib.repeat(" ", spaces / 2);
    return r.copySafeness(str, pre + str + post);
  }
  _exports.center = center;
  function default_(val, def, bool) {
    if (bool) {
      return val || def;
    } else {
      return val !== undefined ? val : def;
    }
  }
  _exports["default"] = default_;
  function dictsort(val, caseSensitive, by) {
    if (!lib.isObject(val)) {
      throw new lib.TemplateError("dictsort filter: val must be an object");
    }
    var array = [];
    for (var k in val) {
      array.push([k, val[k]]);
    }
    var si;
    if (by === undefined || by === "key") {
      si = 0;
    } else if (by === "value") {
      si = 1;
    } else {
      throw new lib.TemplateError("dictsort filter: You can only sort by either key or value");
    }
    array.sort(function(t1, t2) {
      var a = t1[si];
      var b = t2[si];
      if (!caseSensitive) {
        if (lib.isString(a)) {
          a = a.toUpperCase();
        }
        if (lib.isString(b)) {
          b = b.toUpperCase();
        }
      }
      return a > b ? 1 : a === b ? 0 : -1;
    });
    return array;
  }
  _exports.dictsort = dictsort;
  function dump(obj, spaces) {
    return JSON.stringify(obj, null, spaces);
  }
  _exports.dump = dump;
  function escape(str) {
    if (str instanceof r.SafeString) {
      return str;
    }
    str = str === null || str === undefined ? "" : str;
    return r.markSafe(lib.escape(str.toString()));
  }
  _exports.escape = escape;
  function safe(str) {
    if (str instanceof r.SafeString) {
      return str;
    }
    str = str === null || str === undefined ? "" : str;
    return r.markSafe(str.toString());
  }
  _exports.safe = safe;
  function first(arr) {
    return arr[0];
  }
  _exports.first = first;
  function forceescape(str) {
    str = str === null || str === undefined ? "" : str;
    return r.markSafe(lib.escape(str.toString()));
  }
  _exports.forceescape = forceescape;
  function groupby(arr, attr) {
    return lib.groupBy(arr, attr, this.env.opts.throwOnUndefined);
  }
  _exports.groupby = groupby;
  function indent(str, width, indentfirst) {
    str = normalize(str, "");
    if (str === "") {
      return "";
    }
    width = width || 4;
    var lines = str.split(`
`);
    var sp = lib.repeat(" ", width);
    var res = lines.map(function(l, i) {
      return i === 0 && !indentfirst ? l : "" + sp + l;
    }).join(`
`);
    return r.copySafeness(str, res);
  }
  _exports.indent = indent;
  function join(arr, del, attr) {
    del = del || "";
    if (attr) {
      arr = lib.map(arr, function(v) {
        return v[attr];
      });
    }
    return arr.join(del);
  }
  _exports.join = join;
  function last(arr) {
    return arr[arr.length - 1];
  }
  _exports.last = last;
  function lengthFilter(val) {
    var value = normalize(val, "");
    if (value !== undefined) {
      if (typeof Map === "function" && value instanceof Map || typeof Set === "function" && value instanceof Set) {
        return value.size;
      }
      if (lib.isObject(value) && !(value instanceof r.SafeString)) {
        return lib.keys(value).length;
      }
      return value.length;
    }
    return 0;
  }
  _exports.length = lengthFilter;
  function list(val) {
    if (lib.isString(val)) {
      return val.split("");
    } else if (lib.isObject(val)) {
      return lib._entries(val || {}).map(function(_ref) {
        var key = _ref[0], value = _ref[1];
        return {
          key,
          value
        };
      });
    } else if (lib.isArray(val)) {
      return val;
    } else {
      throw new lib.TemplateError("list filter: type not iterable");
    }
  }
  _exports.list = list;
  function lower(str) {
    str = normalize(str, "");
    return str.toLowerCase();
  }
  _exports.lower = lower;
  function nl2br(str) {
    if (str === null || str === undefined) {
      return "";
    }
    return r.copySafeness(str, str.replace(/\r\n|\n/g, `<br />
`));
  }
  _exports.nl2br = nl2br;
  function random(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
  }
  _exports.random = random;
  function getSelectOrReject(expectedTestResult) {
    function filter(arr, testName, secondArg) {
      if (testName === undefined) {
        testName = "truthy";
      }
      var context = this;
      var test = context.env.getTest(testName);
      return lib.toArray(arr).filter(function examineTestResult(item) {
        return test.call(context, item, secondArg) === expectedTestResult;
      });
    }
    return filter;
  }
  _exports.reject = getSelectOrReject(false);
  function rejectattr(arr, attr) {
    return arr.filter(function(item) {
      return !item[attr];
    });
  }
  _exports.rejectattr = rejectattr;
  _exports.select = getSelectOrReject(true);
  function selectattr(arr, attr) {
    return arr.filter(function(item) {
      return !!item[attr];
    });
  }
  _exports.selectattr = selectattr;
  function replace(str, old, new_, maxCount) {
    var originalStr = str;
    if (old instanceof RegExp) {
      return str.replace(old, new_);
    }
    if (typeof maxCount === "undefined") {
      maxCount = -1;
    }
    var res = "";
    if (typeof old === "number") {
      old = "" + old;
    } else if (typeof old !== "string") {
      return str;
    }
    if (typeof str === "number") {
      str = "" + str;
    }
    if (typeof str !== "string" && !(str instanceof r.SafeString)) {
      return str;
    }
    if (old === "") {
      res = new_ + str.split("").join(new_) + new_;
      return r.copySafeness(str, res);
    }
    var nextIndex = str.indexOf(old);
    if (maxCount === 0 || nextIndex === -1) {
      return str;
    }
    var pos = 0;
    var count = 0;
    while (nextIndex > -1 && (maxCount === -1 || count < maxCount)) {
      res += str.substring(pos, nextIndex) + new_;
      pos = nextIndex + old.length;
      count++;
      nextIndex = str.indexOf(old, pos);
    }
    if (pos < str.length) {
      res += str.substring(pos);
    }
    return r.copySafeness(originalStr, res);
  }
  _exports.replace = replace;
  function reverse(val) {
    var arr;
    if (lib.isString(val)) {
      arr = list(val);
    } else {
      arr = lib.map(val, function(v) {
        return v;
      });
    }
    arr.reverse();
    if (lib.isString(val)) {
      return r.copySafeness(val, arr.join(""));
    }
    return arr;
  }
  _exports.reverse = reverse;
  function round(val, precision, method) {
    precision = precision || 0;
    var factor = Math.pow(10, precision);
    var rounder;
    if (method === "ceil") {
      rounder = Math.ceil;
    } else if (method === "floor") {
      rounder = Math.floor;
    } else {
      rounder = Math.round;
    }
    return rounder(val * factor) / factor;
  }
  _exports.round = round;
  function slice(arr, slices, fillWith) {
    var sliceLength = Math.floor(arr.length / slices);
    var extra = arr.length % slices;
    var res = [];
    var offset = 0;
    for (var i = 0;i < slices; i++) {
      var start = offset + i * sliceLength;
      if (i < extra) {
        offset++;
      }
      var end = offset + (i + 1) * sliceLength;
      var currSlice = arr.slice(start, end);
      if (fillWith && i >= extra) {
        currSlice.push(fillWith);
      }
      res.push(currSlice);
    }
    return res;
  }
  _exports.slice = slice;
  function sum(arr, attr, start) {
    if (start === undefined) {
      start = 0;
    }
    if (attr) {
      arr = lib.map(arr, function(v) {
        return v[attr];
      });
    }
    return start + arr.reduce(function(a, b) {
      return a + b;
    }, 0);
  }
  _exports.sum = sum;
  _exports.sort = r.makeMacro(["value", "reverse", "case_sensitive", "attribute"], [], function sortFilter(arr, reversed, caseSens, attr) {
    var _this = this;
    var array = lib.map(arr, function(v) {
      return v;
    });
    var getAttribute = lib.getAttrGetter(attr);
    array.sort(function(a, b) {
      var x = attr ? getAttribute(a) : a;
      var y = attr ? getAttribute(b) : b;
      if (_this.env.opts.throwOnUndefined && attr && (x === undefined || y === undefined)) {
        throw new TypeError('sort: attribute "' + attr + '" resolved to undefined');
      }
      if (!caseSens && lib.isString(x) && lib.isString(y)) {
        x = x.toLowerCase();
        y = y.toLowerCase();
      }
      if (x < y) {
        return reversed ? 1 : -1;
      } else if (x > y) {
        return reversed ? -1 : 1;
      } else {
        return 0;
      }
    });
    return array;
  });
  function string(obj) {
    return r.copySafeness(obj, obj);
  }
  _exports.string = string;
  function striptags(input, preserveLinebreaks) {
    input = normalize(input, "");
    var tags = /<\/?([a-z][a-z0-9]*)\b[^>]*>|<!--[\s\S]*?-->/gi;
    var trimmedInput = trim(input.replace(tags, ""));
    var res = "";
    if (preserveLinebreaks) {
      res = trimmedInput.replace(/^ +| +$/gm, "").replace(/ +/g, " ").replace(/(\r\n)/g, `
`).replace(/\n\n\n+/g, `

`);
    } else {
      res = trimmedInput.replace(/\s+/gi, " ");
    }
    return r.copySafeness(input, res);
  }
  _exports.striptags = striptags;
  function title(str) {
    str = normalize(str, "");
    var words = str.split(" ").map(function(word) {
      return capitalize(word);
    });
    return r.copySafeness(str, words.join(" "));
  }
  _exports.title = title;
  function trim(str) {
    return r.copySafeness(str, str.replace(/^\s*|\s*$/g, ""));
  }
  _exports.trim = trim;
  function truncate(input, length, killwords, end) {
    var orig = input;
    input = normalize(input, "");
    length = length || 255;
    if (input.length <= length) {
      return input;
    }
    if (killwords) {
      input = input.substring(0, length);
    } else {
      var idx = input.lastIndexOf(" ", length);
      if (idx === -1) {
        idx = length;
      }
      input = input.substring(0, idx);
    }
    input += end !== undefined && end !== null ? end : "...";
    return r.copySafeness(orig, input);
  }
  _exports.truncate = truncate;
  function upper(str) {
    str = normalize(str, "");
    return str.toUpperCase();
  }
  _exports.upper = upper;
  function urlencode(obj) {
    var enc = encodeURIComponent;
    if (lib.isString(obj)) {
      return enc(obj);
    } else {
      var keyvals = lib.isArray(obj) ? obj : lib._entries(obj);
      return keyvals.map(function(_ref2) {
        var k = _ref2[0], v = _ref2[1];
        return enc(k) + "=" + enc(v);
      }).join("&");
    }
  }
  _exports.urlencode = urlencode;
  var puncRe = /^(?:\(|<|&lt;)?(.*?)(?:\.|,|\)|\n|&gt;)?$/;
  var emailRe = /^[\w.!#$%&'*+\-\/=?\^`{|}~]+@[a-z\d\-]+(\.[a-z\d\-]+)+$/i;
  var httpHttpsRe = /^https?:\/\/.*$/;
  var wwwRe = /^www\./;
  var tldRe = /\.(?:org|net|com)(?:\:|\/|$)/;
  function urlize(str, length, nofollow) {
    if (isNaN(length)) {
      length = Infinity;
    }
    var noFollowAttr = nofollow === true ? ' rel="nofollow"' : "";
    var words = str.split(/(\s+)/).filter(function(word) {
      return word && word.length;
    }).map(function(word) {
      var matches = word.match(puncRe);
      var possibleUrl = matches ? matches[1] : word;
      var shortUrl = possibleUrl.substr(0, length);
      if (httpHttpsRe.test(possibleUrl)) {
        return '<a href="' + possibleUrl + '"' + noFollowAttr + ">" + shortUrl + "</a>";
      }
      if (wwwRe.test(possibleUrl)) {
        return '<a href="http://' + possibleUrl + '"' + noFollowAttr + ">" + shortUrl + "</a>";
      }
      if (emailRe.test(possibleUrl)) {
        return '<a href="mailto:' + possibleUrl + '">' + possibleUrl + "</a>";
      }
      if (tldRe.test(possibleUrl)) {
        return '<a href="http://' + possibleUrl + '"' + noFollowAttr + ">" + shortUrl + "</a>";
      }
      return word;
    });
    return words.join("");
  }
  _exports.urlize = urlize;
  function wordcount(str) {
    str = normalize(str, "");
    var words = str ? str.match(/\w+/g) : null;
    return words ? words.length : null;
  }
  _exports.wordcount = wordcount;
  function float(val, def) {
    var res = parseFloat(val);
    return isNaN(res) ? def : res;
  }
  _exports.float = float;
  var intFilter = r.makeMacro(["value", "default", "base"], [], function doInt(value, defaultValue, base) {
    if (base === undefined) {
      base = 10;
    }
    var res = parseInt(value, base);
    return isNaN(res) ? defaultValue : res;
  });
  _exports.int = intFilter;
  _exports.d = _exports.default;
  _exports.e = _exports.escape;
});

// node_modules/nunjucks/src/loader.js
var require_loader = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var path = __require("path");
  var _require = require_object();
  var EmitterObj = _require.EmitterObj;
  module.exports = /* @__PURE__ */ function(_EmitterObj) {
    _inheritsLoose(Loader, _EmitterObj);
    function Loader() {
      return _EmitterObj.apply(this, arguments) || this;
    }
    var _proto = Loader.prototype;
    _proto.resolve = function resolve(from, to) {
      return path.resolve(path.dirname(from), to);
    };
    _proto.isRelative = function isRelative(filename) {
      return filename.indexOf("./") === 0 || filename.indexOf("../") === 0;
    };
    return Loader;
  }(EmitterObj);
});

// node_modules/nunjucks/src/precompiled-loader.js
var require_precompiled_loader = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var Loader = require_loader();
  var PrecompiledLoader = /* @__PURE__ */ function(_Loader) {
    _inheritsLoose(PrecompiledLoader, _Loader);
    function PrecompiledLoader(compiledTemplates) {
      var _this;
      _this = _Loader.call(this) || this;
      _this.precompiled = compiledTemplates || {};
      return _this;
    }
    var _proto = PrecompiledLoader.prototype;
    _proto.getSource = function getSource(name) {
      if (this.precompiled[name]) {
        return {
          src: {
            type: "code",
            obj: this.precompiled[name]
          },
          path: name
        };
      }
      return null;
    };
    return PrecompiledLoader;
  }(Loader);
  module.exports = {
    PrecompiledLoader
  };
});

// node_modules/nunjucks/src/node-loaders.js
var require_node_loaders = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var fs = __require("fs");
  var path = __require("path");
  var Loader = require_loader();
  var _require = require_precompiled_loader();
  var PrecompiledLoader = _require.PrecompiledLoader;
  var chokidar;
  var FileSystemLoader = /* @__PURE__ */ function(_Loader) {
    _inheritsLoose(FileSystemLoader, _Loader);
    function FileSystemLoader(searchPaths, opts) {
      var _this;
      _this = _Loader.call(this) || this;
      if (typeof opts === "boolean") {
        console.log("[nunjucks] Warning: you passed a boolean as the second " + "argument to FileSystemLoader, but it now takes an options " + "object. See http://mozilla.github.io/nunjucks/api.html#filesystemloader");
      }
      opts = opts || {};
      _this.pathsToNames = {};
      _this.noCache = !!opts.noCache;
      if (searchPaths) {
        searchPaths = Array.isArray(searchPaths) ? searchPaths : [searchPaths];
        _this.searchPaths = searchPaths.map(path.normalize);
      } else {
        _this.searchPaths = ["."];
      }
      if (opts.watch) {
        try {
          chokidar = (()=>{throw new Error("Cannot require module "+"chokidar");})();
        } catch (e) {
          throw new Error("watch requires chokidar to be installed");
        }
        var paths = _this.searchPaths.filter(fs.existsSync);
        var watcher = chokidar.watch(paths);
        watcher.on("all", function(event, fullname) {
          fullname = path.resolve(fullname);
          if (event === "change" && fullname in _this.pathsToNames) {
            _this.emit("update", _this.pathsToNames[fullname], fullname);
          }
        });
        watcher.on("error", function(error) {
          console.log("Watcher error: " + error);
        });
      }
      return _this;
    }
    var _proto = FileSystemLoader.prototype;
    _proto.getSource = function getSource(name) {
      var fullpath = null;
      var paths = this.searchPaths;
      for (var i = 0;i < paths.length; i++) {
        var basePath = path.resolve(paths[i]);
        var p = path.resolve(paths[i], name);
        if (p.indexOf(basePath) === 0 && fs.existsSync(p)) {
          fullpath = p;
          break;
        }
      }
      if (!fullpath) {
        return null;
      }
      this.pathsToNames[fullpath] = name;
      var source = {
        src: fs.readFileSync(fullpath, "utf-8"),
        path: fullpath,
        noCache: this.noCache
      };
      this.emit("load", name, source);
      return source;
    };
    return FileSystemLoader;
  }(Loader);
  var NodeResolveLoader = /* @__PURE__ */ function(_Loader2) {
    _inheritsLoose(NodeResolveLoader, _Loader2);
    function NodeResolveLoader(opts) {
      var _this2;
      _this2 = _Loader2.call(this) || this;
      opts = opts || {};
      _this2.pathsToNames = {};
      _this2.noCache = !!opts.noCache;
      if (opts.watch) {
        try {
          chokidar = (()=>{throw new Error("Cannot require module "+"chokidar");})();
        } catch (e) {
          throw new Error("watch requires chokidar to be installed");
        }
        _this2.watcher = chokidar.watch();
        _this2.watcher.on("change", function(fullname) {
          _this2.emit("update", _this2.pathsToNames[fullname], fullname);
        });
        _this2.watcher.on("error", function(error) {
          console.log("Watcher error: " + error);
        });
        _this2.on("load", function(name, source) {
          _this2.watcher.add(source.path);
        });
      }
      return _this2;
    }
    var _proto2 = NodeResolveLoader.prototype;
    _proto2.getSource = function getSource(name) {
      if (/^\.?\.?(\/|\\)/.test(name)) {
        return null;
      }
      if (/^[A-Z]:/.test(name)) {
        return null;
      }
      var fullpath;
      try {
        fullpath = __require.resolve(name);
      } catch (e) {
        return null;
      }
      this.pathsToNames[fullpath] = name;
      var source = {
        src: fs.readFileSync(fullpath, "utf-8"),
        path: fullpath,
        noCache: this.noCache
      };
      this.emit("load", name, source);
      return source;
    };
    return NodeResolveLoader;
  }(Loader);
  module.exports = {
    FileSystemLoader,
    PrecompiledLoader,
    NodeResolveLoader
  };
});

// node_modules/nunjucks/src/tests.js
var require_tests = __commonJS(function(exports) {
  var SafeString = require_runtime().SafeString;
  function callable(value) {
    return typeof value === "function";
  }
  exports.callable = callable;
  function defined(value) {
    return value !== undefined;
  }
  exports.defined = defined;
  function divisibleby(one, two) {
    return one % two === 0;
  }
  exports.divisibleby = divisibleby;
  function escaped(value) {
    return value instanceof SafeString;
  }
  exports.escaped = escaped;
  function equalto(one, two) {
    return one === two;
  }
  exports.equalto = equalto;
  exports.eq = exports.equalto;
  exports.sameas = exports.equalto;
  function even(value) {
    return value % 2 === 0;
  }
  exports.even = even;
  function falsy(value) {
    return !value;
  }
  exports.falsy = falsy;
  function ge(one, two) {
    return one >= two;
  }
  exports.ge = ge;
  function greaterthan(one, two) {
    return one > two;
  }
  exports.greaterthan = greaterthan;
  exports.gt = exports.greaterthan;
  function le(one, two) {
    return one <= two;
  }
  exports.le = le;
  function lessthan(one, two) {
    return one < two;
  }
  exports.lessthan = lessthan;
  exports.lt = exports.lessthan;
  function lower(value) {
    return value.toLowerCase() === value;
  }
  exports.lower = lower;
  function ne(one, two) {
    return one !== two;
  }
  exports.ne = ne;
  function nullTest(value) {
    return value === null;
  }
  exports.null = nullTest;
  function number(value) {
    return typeof value === "number";
  }
  exports.number = number;
  function odd(value) {
    return value % 2 === 1;
  }
  exports.odd = odd;
  function string(value) {
    return typeof value === "string";
  }
  exports.string = string;
  function truthy(value) {
    return !!value;
  }
  exports.truthy = truthy;
  function undefinedTest(value) {
    return value === undefined;
  }
  exports.undefined = undefinedTest;
  function upper(value) {
    return value.toUpperCase() === value;
  }
  exports.upper = upper;
  function iterable(value) {
    if (typeof Symbol !== "undefined") {
      return !!value[Symbol.iterator];
    } else {
      return Array.isArray(value) || typeof value === "string";
    }
  }
  exports.iterable = iterable;
  function mapping(value) {
    var bool = value !== null && value !== undefined && typeof value === "object" && !Array.isArray(value);
    if (Set) {
      return bool && !(value instanceof Set);
    } else {
      return bool;
    }
  }
  exports.mapping = mapping;
});

// node_modules/nunjucks/src/globals.js
var require_globals = __commonJS(function(exports, module) {
  function _cycler(items) {
    var index = -1;
    return {
      current: null,
      reset: function reset() {
        index = -1;
        this.current = null;
      },
      next: function next() {
        index++;
        if (index >= items.length) {
          index = 0;
        }
        this.current = items[index];
        return this.current;
      }
    };
  }
  function _joiner(sep) {
    sep = sep || ",";
    var first = true;
    return function() {
      var val = first ? "" : sep;
      first = false;
      return val;
    };
  }
  function globals() {
    return {
      range: function range(start, stop, step) {
        if (typeof stop === "undefined") {
          stop = start;
          start = 0;
          step = 1;
        } else if (!step) {
          step = 1;
        }
        var arr = [];
        if (step > 0) {
          for (var i = start;i < stop; i += step) {
            arr.push(i);
          }
        } else {
          for (var _i = start;_i > stop; _i += step) {
            arr.push(_i);
          }
        }
        return arr;
      },
      cycler: function cycler() {
        return _cycler(Array.prototype.slice.call(arguments));
      },
      joiner: function joiner(sep) {
        return _joiner(sep);
      }
    };
  }
  module.exports = globals;
});

// node_modules/nunjucks/src/express-app.js
var require_express_app = __commonJS(function(exports, module) {
  var path = __require("path");
  module.exports = function express(env, app) {
    function NunjucksView(name, opts) {
      this.name = name;
      this.path = name;
      this.defaultEngine = opts.defaultEngine;
      this.ext = path.extname(name);
      if (!this.ext && !this.defaultEngine) {
        throw new Error("No default engine was specified and no extension was provided.");
      }
      if (!this.ext) {
        this.name += this.ext = (this.defaultEngine[0] !== "." ? "." : "") + this.defaultEngine;
      }
    }
    NunjucksView.prototype.render = function render(opts, cb) {
      env.render(this.name, opts, cb);
    };
    app.set("view", NunjucksView);
    app.set("nunjucksEnv", env);
    return env;
  };
});

// node_modules/nunjucks/src/environment.js
var require_environment = __commonJS(function(exports, module) {
  function _inheritsLoose(subClass, superClass) {
    subClass.prototype = Object.create(superClass.prototype);
    subClass.prototype.constructor = subClass;
    _setPrototypeOf(subClass, superClass);
  }
  function _setPrototypeOf(o, p) {
    _setPrototypeOf = Object.setPrototypeOf ? Object.setPrototypeOf.bind() : function _setPrototypeOf(o, p) {
      o.__proto__ = p;
      return o;
    };
    return _setPrototypeOf(o, p);
  }
  var asap = require_asap();
  var _waterfall = require_a_sync_waterfall();
  var lib = require_lib();
  var compiler = require_compiler();
  var filters = require_filters();
  var _require = require_node_loaders();
  var FileSystemLoader = _require.FileSystemLoader;
  var WebLoader = _require.WebLoader;
  var PrecompiledLoader = _require.PrecompiledLoader;
  var tests = require_tests();
  var globals = require_globals();
  var _require2 = require_object();
  var Obj = _require2.Obj;
  var EmitterObj = _require2.EmitterObj;
  var globalRuntime = require_runtime();
  var handleError = globalRuntime.handleError;
  var Frame = globalRuntime.Frame;
  var expressApp = require_express_app();
  function callbackAsap(cb, err, res) {
    asap(function() {
      cb(err, res);
    });
  }
  var noopTmplSrc = {
    type: "code",
    obj: {
      root: function root(env, context, frame, runtime, cb) {
        try {
          cb(null, "");
        } catch (e) {
          cb(handleError(e, null, null));
        }
      }
    }
  };
  var Environment = /* @__PURE__ */ function(_EmitterObj) {
    _inheritsLoose(Environment, _EmitterObj);
    function Environment() {
      return _EmitterObj.apply(this, arguments) || this;
    }
    var _proto = Environment.prototype;
    _proto.init = function init(loaders, opts) {
      var _this = this;
      opts = this.opts = opts || {};
      this.opts.dev = !!opts.dev;
      this.opts.autoescape = opts.autoescape != null ? opts.autoescape : true;
      this.opts.throwOnUndefined = !!opts.throwOnUndefined;
      this.opts.trimBlocks = !!opts.trimBlocks;
      this.opts.lstripBlocks = !!opts.lstripBlocks;
      this.loaders = [];
      if (!loaders) {
        if (FileSystemLoader) {
          this.loaders = [new FileSystemLoader("views")];
        } else if (WebLoader) {
          this.loaders = [new WebLoader("/views")];
        }
      } else {
        this.loaders = lib.isArray(loaders) ? loaders : [loaders];
      }
      if (typeof window !== "undefined" && window.nunjucksPrecompiled) {
        this.loaders.unshift(new PrecompiledLoader(window.nunjucksPrecompiled));
      }
      this._initLoaders();
      this.globals = globals();
      this.filters = {};
      this.tests = {};
      this.asyncFilters = [];
      this.extensions = {};
      this.extensionsList = [];
      lib._entries(filters).forEach(function(_ref) {
        var name = _ref[0], filter = _ref[1];
        return _this.addFilter(name, filter);
      });
      lib._entries(tests).forEach(function(_ref2) {
        var name = _ref2[0], test = _ref2[1];
        return _this.addTest(name, test);
      });
    };
    _proto._initLoaders = function _initLoaders() {
      var _this2 = this;
      this.loaders.forEach(function(loader) {
        loader.cache = {};
        if (typeof loader.on === "function") {
          loader.on("update", function(name, fullname) {
            loader.cache[name] = null;
            _this2.emit("update", name, fullname, loader);
          });
          loader.on("load", function(name, source) {
            _this2.emit("load", name, source, loader);
          });
        }
      });
    };
    _proto.invalidateCache = function invalidateCache() {
      this.loaders.forEach(function(loader) {
        loader.cache = {};
      });
    };
    _proto.addExtension = function addExtension(name, extension) {
      extension.__name = name;
      this.extensions[name] = extension;
      this.extensionsList.push(extension);
      return this;
    };
    _proto.removeExtension = function removeExtension(name) {
      var extension = this.getExtension(name);
      if (!extension) {
        return;
      }
      this.extensionsList = lib.without(this.extensionsList, extension);
      delete this.extensions[name];
    };
    _proto.getExtension = function getExtension(name) {
      return this.extensions[name];
    };
    _proto.hasExtension = function hasExtension(name) {
      return !!this.extensions[name];
    };
    _proto.addGlobal = function addGlobal(name, value) {
      this.globals[name] = value;
      return this;
    };
    _proto.getGlobal = function getGlobal(name) {
      if (typeof this.globals[name] === "undefined") {
        throw new Error("global not found: " + name);
      }
      return this.globals[name];
    };
    _proto.addFilter = function addFilter(name, func, async) {
      var wrapped = func;
      if (async) {
        this.asyncFilters.push(name);
      }
      this.filters[name] = wrapped;
      return this;
    };
    _proto.getFilter = function getFilter(name) {
      if (!this.filters[name]) {
        throw new Error("filter not found: " + name);
      }
      return this.filters[name];
    };
    _proto.addTest = function addTest(name, func) {
      this.tests[name] = func;
      return this;
    };
    _proto.getTest = function getTest(name) {
      if (!this.tests[name]) {
        throw new Error("test not found: " + name);
      }
      return this.tests[name];
    };
    _proto.resolveTemplate = function resolveTemplate(loader, parentName, filename) {
      var isRelative = loader.isRelative && parentName ? loader.isRelative(filename) : false;
      return isRelative && loader.resolve ? loader.resolve(parentName, filename) : filename;
    };
    _proto.getTemplate = function getTemplate(name, eagerCompile, parentName, ignoreMissing, cb) {
      var _this3 = this;
      var that = this;
      var tmpl = null;
      if (name && name.raw) {
        name = name.raw;
      }
      if (lib.isFunction(parentName)) {
        cb = parentName;
        parentName = null;
        eagerCompile = eagerCompile || false;
      }
      if (lib.isFunction(eagerCompile)) {
        cb = eagerCompile;
        eagerCompile = false;
      }
      if (name instanceof Template) {
        tmpl = name;
      } else if (typeof name !== "string") {
        throw new Error("template names must be a string: " + name);
      } else {
        for (var i = 0;i < this.loaders.length; i++) {
          var loader = this.loaders[i];
          tmpl = loader.cache[this.resolveTemplate(loader, parentName, name)];
          if (tmpl) {
            break;
          }
        }
      }
      if (tmpl) {
        if (eagerCompile) {
          tmpl.compile();
        }
        if (cb) {
          cb(null, tmpl);
          return;
        } else {
          return tmpl;
        }
      }
      var syncResult;
      var createTemplate = function createTemplate(err, info) {
        if (!info && !err && !ignoreMissing) {
          err = new Error("template not found: " + name);
        }
        if (err) {
          if (cb) {
            cb(err);
            return;
          } else {
            throw err;
          }
        }
        var newTmpl;
        if (!info) {
          newTmpl = new Template(noopTmplSrc, _this3, "", eagerCompile);
        } else {
          newTmpl = new Template(info.src, _this3, info.path, eagerCompile);
          if (!info.noCache) {
            info.loader.cache[name] = newTmpl;
          }
        }
        if (cb) {
          cb(null, newTmpl);
        } else {
          syncResult = newTmpl;
        }
      };
      lib.asyncIter(this.loaders, function(loader, i, next, done) {
        function handle(err, src) {
          if (err) {
            done(err);
          } else if (src) {
            src.loader = loader;
            done(null, src);
          } else {
            next();
          }
        }
        name = that.resolveTemplate(loader, parentName, name);
        if (loader.async) {
          loader.getSource(name, handle);
        } else {
          handle(null, loader.getSource(name));
        }
      }, createTemplate);
      return syncResult;
    };
    _proto.express = function express(app) {
      return expressApp(this, app);
    };
    _proto.render = function render(name, ctx, cb) {
      if (lib.isFunction(ctx)) {
        cb = ctx;
        ctx = null;
      }
      var syncResult = null;
      this.getTemplate(name, function(err, tmpl) {
        if (err && cb) {
          callbackAsap(cb, err);
        } else if (err) {
          throw err;
        } else {
          syncResult = tmpl.render(ctx, cb);
        }
      });
      return syncResult;
    };
    _proto.renderString = function renderString(src, ctx, opts, cb) {
      if (lib.isFunction(opts)) {
        cb = opts;
        opts = {};
      }
      opts = opts || {};
      var tmpl = new Template(src, this, opts.path);
      return tmpl.render(ctx, cb);
    };
    _proto.waterfall = function waterfall(tasks, callback, forceAsync) {
      return _waterfall(tasks, callback, forceAsync);
    };
    return Environment;
  }(EmitterObj);
  var Context = /* @__PURE__ */ function(_Obj) {
    _inheritsLoose(Context, _Obj);
    function Context() {
      return _Obj.apply(this, arguments) || this;
    }
    var _proto2 = Context.prototype;
    _proto2.init = function init(ctx, blocks, env) {
      var _this4 = this;
      this.env = env || new Environment;
      this.ctx = lib.extend({}, ctx);
      this.blocks = {};
      this.exported = [];
      lib.keys(blocks).forEach(function(name) {
        _this4.addBlock(name, blocks[name]);
      });
    };
    _proto2.lookup = function lookup(name) {
      if (name in this.env.globals && !(name in this.ctx)) {
        return this.env.globals[name];
      } else {
        return this.ctx[name];
      }
    };
    _proto2.setVariable = function setVariable(name, val) {
      this.ctx[name] = val;
    };
    _proto2.getVariables = function getVariables() {
      return this.ctx;
    };
    _proto2.addBlock = function addBlock(name, block) {
      this.blocks[name] = this.blocks[name] || [];
      this.blocks[name].push(block);
      return this;
    };
    _proto2.getBlock = function getBlock(name) {
      if (!this.blocks[name]) {
        throw new Error('unknown block "' + name + '"');
      }
      return this.blocks[name][0];
    };
    _proto2.getSuper = function getSuper(env, name, block, frame, runtime, cb) {
      var idx = lib.indexOf(this.blocks[name] || [], block);
      var blk = this.blocks[name][idx + 1];
      var context = this;
      if (idx === -1 || !blk) {
        throw new Error('no super block available for "' + name + '"');
      }
      blk(env, context, frame, runtime, cb);
    };
    _proto2.addExport = function addExport(name) {
      this.exported.push(name);
    };
    _proto2.getExported = function getExported() {
      var _this5 = this;
      var exported = {};
      this.exported.forEach(function(name) {
        exported[name] = _this5.ctx[name];
      });
      return exported;
    };
    return Context;
  }(Obj);
  var Template = /* @__PURE__ */ function(_Obj2) {
    _inheritsLoose(Template, _Obj2);
    function Template() {
      return _Obj2.apply(this, arguments) || this;
    }
    var _proto3 = Template.prototype;
    _proto3.init = function init(src, env, path, eagerCompile) {
      this.env = env || new Environment;
      if (lib.isObject(src)) {
        switch (src.type) {
          case "code":
            this.tmplProps = src.obj;
            break;
          case "string":
            this.tmplStr = src.obj;
            break;
          default:
            throw new Error("Unexpected template object type " + src.type + "; expected 'code', or 'string'");
        }
      } else if (lib.isString(src)) {
        this.tmplStr = src;
      } else {
        throw new Error("src must be a string or an object describing the source");
      }
      this.path = path;
      if (eagerCompile) {
        try {
          this._compile();
        } catch (err) {
          throw lib._prettifyError(this.path, this.env.opts.dev, err);
        }
      } else {
        this.compiled = false;
      }
    };
    _proto3.render = function render(ctx, parentFrame, cb) {
      var _this6 = this;
      if (typeof ctx === "function") {
        cb = ctx;
        ctx = {};
      } else if (typeof parentFrame === "function") {
        cb = parentFrame;
        parentFrame = null;
      }
      var forceAsync = !parentFrame;
      try {
        this.compile();
      } catch (e) {
        var err = lib._prettifyError(this.path, this.env.opts.dev, e);
        if (cb) {
          return callbackAsap(cb, err);
        } else {
          throw err;
        }
      }
      var context = new Context(ctx || {}, this.blocks, this.env);
      var frame = parentFrame ? parentFrame.push(true) : new Frame;
      frame.topLevel = true;
      var syncResult = null;
      var didError = false;
      this.rootRenderFunc(this.env, context, frame, globalRuntime, function(err, res) {
        if (didError && cb && typeof res !== "undefined") {
          return;
        }
        if (err) {
          err = lib._prettifyError(_this6.path, _this6.env.opts.dev, err);
          didError = true;
        }
        if (cb) {
          if (forceAsync) {
            callbackAsap(cb, err, res);
          } else {
            cb(err, res);
          }
        } else {
          if (err) {
            throw err;
          }
          syncResult = res;
        }
      });
      return syncResult;
    };
    _proto3.getExported = function getExported(ctx, parentFrame, cb) {
      if (typeof ctx === "function") {
        cb = ctx;
        ctx = {};
      }
      if (typeof parentFrame === "function") {
        cb = parentFrame;
        parentFrame = null;
      }
      try {
        this.compile();
      } catch (e) {
        if (cb) {
          return cb(e);
        } else {
          throw e;
        }
      }
      var frame = parentFrame ? parentFrame.push() : new Frame;
      frame.topLevel = true;
      var context = new Context(ctx || {}, this.blocks, this.env);
      this.rootRenderFunc(this.env, context, frame, globalRuntime, function(err) {
        if (err) {
          cb(err, null);
        } else {
          cb(null, context.getExported());
        }
      });
    };
    _proto3.compile = function compile() {
      if (!this.compiled) {
        this._compile();
      }
    };
    _proto3._compile = function _compile() {
      var props;
      if (this.tmplProps) {
        props = this.tmplProps;
      } else {
        var source = compiler.compile(this.tmplStr, this.env.asyncFilters, this.env.extensionsList, this.path, this.env.opts);
        var func = new Function(source);
        props = func();
      }
      this.blocks = this._getBlocks(props);
      this.rootRenderFunc = props.root;
      this.compiled = true;
    };
    _proto3._getBlocks = function _getBlocks(props) {
      var blocks = {};
      lib.keys(props).forEach(function(k) {
        if (k.slice(0, 2) === "b_") {
          blocks[k.slice(2)] = props[k];
        }
      });
      return blocks;
    };
    return Template;
  }(Obj);
  module.exports = {
    Environment,
    Template
  };
});

// node_modules/nunjucks/src/precompile-global.js
var require_precompile_global = __commonJS(function(exports, module) {
  function precompileGlobal(templates, opts) {
    var out = "";
    opts = opts || {};
    for (var i = 0;i < templates.length; i++) {
      var name = JSON.stringify(templates[i].name);
      var template = templates[i].template;
      out += "(function() {" + "(window.nunjucksPrecompiled = window.nunjucksPrecompiled || {})" + "[" + name + `] = (function() {
` + template + `
})();
`;
      if (opts.asFunction) {
        out += "return function(ctx, cb) { return nunjucks.render(" + name + `, ctx, cb); }
`;
      }
      out += `})();
`;
    }
    return out;
  }
  module.exports = precompileGlobal;
});

// node_modules/nunjucks/src/precompile.js
var require_precompile = __commonJS(function(exports, module) {
  var fs = __require("fs");
  var path = __require("path");
  var _require = require_lib();
  var _prettifyError = _require._prettifyError;
  var compiler = require_compiler();
  var _require2 = require_environment();
  var Environment = _require2.Environment;
  var precompileGlobal = require_precompile_global();
  function match(filename, patterns) {
    if (!Array.isArray(patterns)) {
      return false;
    }
    return patterns.some(function(pattern) {
      return filename.match(pattern);
    });
  }
  function precompileString(str, opts) {
    opts = opts || {};
    opts.isString = true;
    var env = opts.env || new Environment([]);
    var wrapper = opts.wrapper || precompileGlobal;
    if (!opts.name) {
      throw new Error('the "name" option is required when compiling a string');
    }
    return wrapper([_precompile(str, opts.name, env)], opts);
  }
  function precompile(input, opts) {
    opts = opts || {};
    var env = opts.env || new Environment([]);
    var wrapper = opts.wrapper || precompileGlobal;
    if (opts.isString) {
      return precompileString(input, opts);
    }
    var pathStats = fs.existsSync(input) && fs.statSync(input);
    var precompiled = [];
    var templates = [];
    function addTemplates(dir) {
      fs.readdirSync(dir).forEach(function(file) {
        var filepath = path.join(dir, file);
        var subpath = filepath.substr(path.join(input, "/").length);
        var stat = fs.statSync(filepath);
        if (stat && stat.isDirectory()) {
          subpath += "/";
          if (!match(subpath, opts.exclude)) {
            addTemplates(filepath);
          }
        } else if (match(subpath, opts.include)) {
          templates.push(filepath);
        }
      });
    }
    if (pathStats.isFile()) {
      precompiled.push(_precompile(fs.readFileSync(input, "utf-8"), opts.name || input, env));
    } else if (pathStats.isDirectory()) {
      addTemplates(input);
      for (var i = 0;i < templates.length; i++) {
        var name = templates[i].replace(path.join(input, "/"), "");
        try {
          precompiled.push(_precompile(fs.readFileSync(templates[i], "utf-8"), name, env));
        } catch (e) {
          if (opts.force) {
            console.error(e);
          } else {
            throw e;
          }
        }
      }
    }
    return wrapper(precompiled, opts);
  }
  function _precompile(str, name, env) {
    env = env || new Environment([]);
    var asyncFilters = env.asyncFilters;
    var extensions = env.extensionsList;
    var template;
    name = name.replace(/\\/g, "/");
    try {
      template = compiler.compile(str, asyncFilters, extensions, name, env.opts);
    } catch (err) {
      throw _prettifyError(name, false, err);
    }
    return {
      name,
      template
    };
  }
  module.exports = {
    precompile,
    precompileString
  };
});

// node_modules/nunjucks/src/jinja-compat.js
var require_jinja_compat = __commonJS(function(exports, module) {
  function installCompat() {
    var runtime = this.runtime;
    var lib = this.lib;
    var Compiler = this.compiler.Compiler;
    var Parser = this.parser.Parser;
    var nodes = this.nodes;
    var lexer = this.lexer;
    var orig_contextOrFrameLookup = runtime.contextOrFrameLookup;
    var orig_memberLookup = runtime.memberLookup;
    var orig_Compiler_assertType;
    var orig_Parser_parseAggregate;
    if (Compiler) {
      orig_Compiler_assertType = Compiler.prototype.assertType;
    }
    if (Parser) {
      orig_Parser_parseAggregate = Parser.prototype.parseAggregate;
    }
    function uninstall() {
      runtime.contextOrFrameLookup = orig_contextOrFrameLookup;
      runtime.memberLookup = orig_memberLookup;
      if (Compiler) {
        Compiler.prototype.assertType = orig_Compiler_assertType;
      }
      if (Parser) {
        Parser.prototype.parseAggregate = orig_Parser_parseAggregate;
      }
    }
    runtime.contextOrFrameLookup = function contextOrFrameLookup(context, frame, key) {
      var val = orig_contextOrFrameLookup.apply(this, arguments);
      if (val !== undefined) {
        return val;
      }
      switch (key) {
        case "True":
          return true;
        case "False":
          return false;
        case "None":
          return null;
        default:
          return;
      }
    };
    function getTokensState(tokens) {
      return {
        index: tokens.index,
        lineno: tokens.lineno,
        colno: tokens.colno
      };
    }
    if (process.env.BUILD_TYPE !== "SLIM" && nodes && Compiler && Parser) {
      var Slice = nodes.Node.extend("Slice", {
        fields: ["start", "stop", "step"],
        init: function init(lineno, colno, start, stop, step) {
          start = start || new nodes.Literal(lineno, colno, null);
          stop = stop || new nodes.Literal(lineno, colno, null);
          step = step || new nodes.Literal(lineno, colno, 1);
          this.parent(lineno, colno, start, stop, step);
        }
      });
      Compiler.prototype.assertType = function assertType(node) {
        if (node instanceof Slice) {
          return;
        }
        orig_Compiler_assertType.apply(this, arguments);
      };
      Compiler.prototype.compileSlice = function compileSlice(node, frame) {
        this._emit("(");
        this._compileExpression(node.start, frame);
        this._emit("),(");
        this._compileExpression(node.stop, frame);
        this._emit("),(");
        this._compileExpression(node.step, frame);
        this._emit(")");
      };
      Parser.prototype.parseAggregate = function parseAggregate() {
        var _this = this;
        var origState = getTokensState(this.tokens);
        origState.colno--;
        origState.index--;
        try {
          return orig_Parser_parseAggregate.apply(this);
        } catch (e) {
          var errState = getTokensState(this.tokens);
          var rethrow = function rethrow() {
            lib._assign(_this.tokens, errState);
            return e;
          };
          lib._assign(this.tokens, origState);
          this.peeked = false;
          var tok = this.peekToken();
          if (tok.type !== lexer.TOKEN_LEFT_BRACKET) {
            throw rethrow();
          } else {
            this.nextToken();
          }
          var node = new Slice(tok.lineno, tok.colno);
          var isSlice = false;
          for (var i = 0;i <= node.fields.length; i++) {
            if (this.skip(lexer.TOKEN_RIGHT_BRACKET)) {
              break;
            }
            if (i === node.fields.length) {
              if (isSlice) {
                this.fail("parseSlice: too many slice components", tok.lineno, tok.colno);
              } else {
                break;
              }
            }
            if (this.skip(lexer.TOKEN_COLON)) {
              isSlice = true;
            } else {
              var field = node.fields[i];
              node[field] = this.parseExpression();
              isSlice = this.skip(lexer.TOKEN_COLON) || isSlice;
            }
          }
          if (!isSlice) {
            throw rethrow();
          }
          return new nodes.Array(tok.lineno, tok.colno, [node]);
        }
      };
    }
    function sliceLookup(obj, start, stop, step) {
      obj = obj || [];
      if (start === null) {
        start = step < 0 ? obj.length - 1 : 0;
      }
      if (stop === null) {
        stop = step < 0 ? -1 : obj.length;
      } else if (stop < 0) {
        stop += obj.length;
      }
      if (start < 0) {
        start += obj.length;
      }
      var results = [];
      for (var i = start;; i += step) {
        if (i < 0 || i > obj.length) {
          break;
        }
        if (step > 0 && i >= stop) {
          break;
        }
        if (step < 0 && i <= stop) {
          break;
        }
        results.push(runtime.memberLookup(obj, i));
      }
      return results;
    }
    function hasOwnProp(obj, key) {
      return Object.prototype.hasOwnProperty.call(obj, key);
    }
    var ARRAY_MEMBERS = {
      pop: function pop(index) {
        if (index === undefined) {
          return this.pop();
        }
        if (index >= this.length || index < 0) {
          throw new Error("KeyError");
        }
        return this.splice(index, 1);
      },
      append: function append(element) {
        return this.push(element);
      },
      remove: function remove(element) {
        for (var i = 0;i < this.length; i++) {
          if (this[i] === element) {
            return this.splice(i, 1);
          }
        }
        throw new Error("ValueError");
      },
      count: function count(element) {
        var count = 0;
        for (var i = 0;i < this.length; i++) {
          if (this[i] === element) {
            count++;
          }
        }
        return count;
      },
      index: function index(element) {
        var i;
        if ((i = this.indexOf(element)) === -1) {
          throw new Error("ValueError");
        }
        return i;
      },
      find: function find(element) {
        return this.indexOf(element);
      },
      insert: function insert(index, elem) {
        return this.splice(index, 0, elem);
      }
    };
    var OBJECT_MEMBERS = {
      items: function items() {
        return lib._entries(this);
      },
      values: function values() {
        return lib._values(this);
      },
      keys: function keys() {
        return lib.keys(this);
      },
      get: function get(key, def) {
        var output = this[key];
        if (output === undefined) {
          output = def;
        }
        return output;
      },
      has_key: function has_key(key) {
        return hasOwnProp(this, key);
      },
      pop: function pop(key, def) {
        var output = this[key];
        if (output === undefined && def !== undefined) {
          output = def;
        } else if (output === undefined) {
          throw new Error("KeyError");
        } else {
          delete this[key];
        }
        return output;
      },
      popitem: function popitem() {
        var keys = lib.keys(this);
        if (!keys.length) {
          throw new Error("KeyError");
        }
        var k = keys[0];
        var val = this[k];
        delete this[k];
        return [k, val];
      },
      setdefault: function setdefault(key, def) {
        if (def === undefined) {
          def = null;
        }
        if (!(key in this)) {
          this[key] = def;
        }
        return this[key];
      },
      update: function update(kwargs) {
        lib._assign(this, kwargs);
        return null;
      }
    };
    OBJECT_MEMBERS.iteritems = OBJECT_MEMBERS.items;
    OBJECT_MEMBERS.itervalues = OBJECT_MEMBERS.values;
    OBJECT_MEMBERS.iterkeys = OBJECT_MEMBERS.keys;
    runtime.memberLookup = function memberLookup(obj, val, autoescape) {
      if (arguments.length === 4) {
        return sliceLookup.apply(this, arguments);
      }
      obj = obj || {};
      if (lib.isArray(obj) && hasOwnProp(ARRAY_MEMBERS, val)) {
        return ARRAY_MEMBERS[val].bind(obj);
      }
      if (lib.isObject(obj) && hasOwnProp(OBJECT_MEMBERS, val)) {
        return OBJECT_MEMBERS[val].bind(obj);
      }
      return orig_memberLookup.apply(this, arguments);
    };
    return uninstall;
  }
  module.exports = installCompat;
});

// node_modules/nunjucks/index.js
var require_nunjucks = __commonJS(function(exports, module) {
  var lib = require_lib();
  var _require = require_environment();
  var Environment = _require.Environment;
  var Template = _require.Template;
  var Loader = require_loader();
  var loaders = require_node_loaders();
  var precompile = require_precompile();
  var compiler = require_compiler();
  var parser = require_parser();
  var lexer = require_lexer();
  var runtime = require_runtime();
  var nodes = require_nodes();
  var installJinjaCompat = require_jinja_compat();
  var e;
  function configure(templatesPath, opts) {
    opts = opts || {};
    if (lib.isObject(templatesPath)) {
      opts = templatesPath;
      templatesPath = null;
    }
    var TemplateLoader;
    if (loaders.FileSystemLoader) {
      TemplateLoader = new loaders.FileSystemLoader(templatesPath, {
        watch: opts.watch,
        noCache: opts.noCache
      });
    } else if (loaders.WebLoader) {
      TemplateLoader = new loaders.WebLoader(templatesPath, {
        useCache: opts.web && opts.web.useCache,
        async: opts.web && opts.web.async
      });
    }
    e = new Environment(TemplateLoader, opts);
    if (opts && opts.express) {
      e.express(opts.express);
    }
    return e;
  }
  module.exports = {
    Environment,
    Template,
    Loader,
    FileSystemLoader: loaders.FileSystemLoader,
    NodeResolveLoader: loaders.NodeResolveLoader,
    PrecompiledLoader: loaders.PrecompiledLoader,
    WebLoader: loaders.WebLoader,
    compiler,
    parser,
    lexer,
    runtime,
    lib,
    nodes,
    installJinjaCompat,
    configure,
    reset: function reset() {
      e = undefined;
    },
    compile: function compile(src, env, path, eagerCompile) {
      if (!e) {
        configure();
      }
      return new Template(src, env, path, eagerCompile);
    },
    render: function render(name, ctx, cb) {
      if (!e) {
        configure();
      }
      return e.render(name, ctx, cb);
    },
    renderString: function renderString(src, ctx, cb) {
      if (!e) {
        configure();
      }
      return e.renderString(src, ctx, cb);
    },
    precompile: precompile ? precompile.precompile : undefined,
    precompileString: precompile ? precompile.precompileString : undefined
  };
});

// node_modules/@getty/agent-bun-runtime/dist/context.js
function createInvocation(parts) {
  const location = { processCwd: parts.processCwd };
  if (parts.hostWorkingDirectory !== undefined)
    location.hostWorkingDirectory = parts.hostWorkingDirectory;
  const identity = {};
  if (parts.hostSessionId !== undefined)
    identity.hostSessionId = parts.hostSessionId;
  if (parts.hostTurnId !== undefined)
    identity.hostTurnId = parts.hostTurnId;
  const invocation = {
    envelopeVersion: 1,
    host: Object.freeze({ kind: parts.host.kind, surface: parts.host.surface }),
    event: Object.freeze({ nativeName: parts.nativeEvent }),
    location: Object.freeze(location),
    identity: Object.freeze(identity),
    native: Object.freeze({ input: deepFreeze(parts.nativeInput) })
  };
  if (parts.tool !== undefined) {
    invocation.tool = Object.freeze({ name: parts.tool.name, input: deepFreeze(parts.tool.input) });
  }
  return Object.freeze(invocation);
}
function deepFreeze(value) {
  if (typeof value === "object" && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value))
      deepFreeze(child);
  }
  return value;
}

// node_modules/@getty/agent-bun-runtime/dist/codec.js
var create;
var implementationOf;

class HookCodec {
  host;
  #implementation;
  constructor(host, implementation) {
    this.host = host;
    this.#implementation = implementation;
    Object.freeze(this);
  }
  static {
    create = (host, implementation) => new HookCodec(host, implementation);
    implementationOf = (codec) => (#implementation in codec) ? codec.#implementation : undefined;
  }
}
function defineCodec(host, implementation) {
  return create(host, Object.freeze({ decode: implementation.decode, encode: implementation.encode }));
}
function codecImplementation(codec) {
  const implementation = typeof codec === "object" && codec !== null ? implementationOf(codec) : undefined;
  if (implementation === undefined) {
    throw new TypeError("the codec is not one of this package's codecs");
  }
  return implementation;
}
function decodeGenericEvent(host, event, input, { processCwd }) {
  return createInvocation({
    host,
    nativeEvent: event,
    processCwd,
    hostWorkingDirectory: typeof input.cwd === "string" ? input.cwd : undefined,
    hostSessionId: typeof input.session_id === "string" ? input.session_id : undefined,
    nativeInput: input
  });
}

// node_modules/@getty/agent-bun-runtime/dist/errors.js
class AgentRuntimeError extends Error {
  name = "AgentRuntimeError";
  code;
  stage;
  constructor(code, stage, message, options) {
    super(message, options);
    this.code = code;
    this.stage = stage;
  }
}

// node_modules/@getty/agent-bun-runtime/dist/effects.js
var PLACEMENTS = [
  "session-start-input",
  "subagent-input",
  "prompt-input",
  "tool-result",
  "tool-batch-result"
];
var DECISIONS = ["allow", "deny", "ask"];
var FIELDS = {
  "no-decision": ["kind"],
  "add-context": ["kind", "text", "audience", "placement"],
  "tool-permission": ["kind", "decision", "reason"],
  "tool-input": ["kind", "input"],
  "notify-user": ["kind", "text"],
  "compaction-instructions": ["kind", "text"]
};
function invalid(message) {
  return new AgentRuntimeError("HOOK_EFFECT_INVALID", "effect", message);
}
function unsupported(message) {
  return new AgentRuntimeError("HOOK_EFFECT_UNSUPPORTED", "effect", message);
}
function validateEffect(value) {
  if (value === undefined)
    throw invalid("the handler returned no effect");
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw invalid("the effect is not an object");
  }
  const effect = value;
  const kind = effect.kind;
  if (typeof kind !== "string")
    throw invalid("the effect has no string kind");
  if (!Object.hasOwn(FIELDS, kind))
    throw unsupported(`effect kind ${JSON.stringify(kind)} is not supported`);
  const allowed = FIELDS[kind];
  for (const key of Object.keys(effect)) {
    if (!allowed.includes(key))
      throw invalid(`effect ${kind} has an unknown field ${JSON.stringify(key)}`);
  }
  if (kind === "add-context") {
    if (typeof effect.text !== "string" || effect.text === "") {
      throw invalid("add-context needs a non-empty string text");
    }
    if (typeof effect.audience !== "string")
      throw invalid("add-context needs an audience");
    if (effect.audience !== "model") {
      throw unsupported(`add-context audience ${JSON.stringify(effect.audience)} is not supported`);
    }
    if (typeof effect.placement !== "string")
      throw invalid("add-context needs a placement");
    if (!PLACEMENTS.includes(effect.placement)) {
      throw unsupported(`add-context placement ${JSON.stringify(effect.placement)} is not supported`);
    }
  }
  if (kind === "notify-user" && (typeof effect.text !== "string" || effect.text === "")) {
    throw invalid("notify-user needs a non-empty string text");
  }
  if (kind === "compaction-instructions" && (typeof effect.text !== "string" || effect.text === "")) {
    throw invalid("compaction-instructions needs a non-empty string text");
  }
  if (kind === "tool-permission") {
    if (typeof effect.decision !== "string")
      throw invalid("tool-permission needs a decision");
    if (!DECISIONS.includes(effect.decision)) {
      throw unsupported(`tool-permission decision ${JSON.stringify(effect.decision)} is not supported`);
    }
    if (effect.reason === undefined) {
      if (effect.decision === "deny")
        throw invalid("tool-permission deny needs a non-empty string reason");
    } else if (typeof effect.reason !== "string" || effect.reason === "") {
      throw invalid("tool-permission reason must be a non-empty string");
    }
  }
  if (kind === "tool-input" && !(isPlainObject(effect.input) && isJson(effect.input, new Set))) {
    throw invalid("tool-input needs an input that is a plain JSON object");
  }
  return effect;
}
function validateEffects(value) {
  if (!Array.isArray(value))
    return Object.freeze([validateEffect(value)]);
  if (value.length === 0)
    throw invalid("the handler returned an empty list of effects");
  const effects = Array.from(value, (element) => validateEffect(element));
  const kinds = new Set;
  for (const { kind } of effects) {
    if (kinds.has(kind))
      throw invalid(`the list of effects has more than one ${kind}`);
    kinds.add(kind);
  }
  if (effects.length > 1 && kinds.has("no-decision")) {
    throw invalid("no-decision cannot be combined with other effects");
  }
  return Object.freeze(effects);
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}
function isJson(value, open) {
  if (value === null || typeof value === "string" || typeof value === "boolean")
    return true;
  if (typeof value === "number")
    return Number.isFinite(value);
  if (!(Array.isArray(value) || isPlainObject(value)) || open.has(value))
    return false;
  open.add(value);
  const ok = Object.values(value).every((child) => isJson(child, open));
  open.delete(value);
  return ok;
}

// node_modules/@getty/agent-bun-runtime/dist/input.js
var DEFAULT_MAX_INPUT_BYTES = 1024 * 1024;
var OPEN_BRACE = 123;
var CLOSE_BRACE = 125;
var OPEN_BRACKET = 91;
var CLOSE_BRACKET = 93;
var QUOTE = 34;
var BACKSLASH = 92;
var BOM = [239, 187, 191];
function isWhitespace(byte) {
  return byte === 32 || byte === 9 || byte === 10 || byte === 13;
}
function inputError(message, cause) {
  return new AgentRuntimeError("HOOK_INPUT_INVALID", "input", message, cause === undefined ? undefined : { cause });
}
async function readJsonObject(stream, options = {}) {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_INPUT_BYTES;
  if (maxBytes !== Number.POSITIVE_INFINITY && (!Number.isSafeInteger(maxBytes) || maxBytes < 1)) {
    throw new RangeError(`maxBytes must be a positive integer or Infinity, got ${maxBytes}`);
  }
  const reader = stream.getReader();
  try {
    return parse(await scan(reader, maxBytes));
  } finally {
    await reader.cancel().catch(() => {});
  }
}
async function scan(reader, maxBytes) {
  const parts = [];
  let consumed = 0;
  let bomBytes = 0;
  let started = false;
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (;; ) {
    let result;
    try {
      result = await reader.read();
    } catch (cause) {
      throw inputError(`stdin could not be read: ${describe(cause)}`, cause);
    }
    if (result.done || result.value === undefined) {
      throw inputError(started ? "stdin ended inside the JSON object (incomplete input)" : bomBytes > 0 && bomBytes < BOM.length ? "stdin is not a JSON object" : "stdin is empty: expected one JSON object");
    }
    const chunk = result.value;
    let from = 0;
    for (let i = 0;i < chunk.length; i++) {
      if (consumed + i >= maxBytes) {
        throw inputError(`stdin holds more than ${maxBytes} bytes before the end of the JSON object`);
      }
      const byte = chunk[i];
      if (!started) {
        const offset = consumed + i;
        if (offset === bomBytes && offset < BOM.length && byte === BOM[offset]) {
          bomBytes++;
          continue;
        }
        if (bomBytes > 0 && bomBytes < BOM.length)
          throw inputError("stdin is not a JSON object");
        if (isWhitespace(byte))
          continue;
        if (byte !== OPEN_BRACE)
          throw inputError("stdin is not a JSON object");
        started = true;
        depth = 1;
        from = i;
        continue;
      }
      if (inString) {
        if (escaped)
          escaped = false;
        else if (byte === BACKSLASH)
          escaped = true;
        else if (byte === QUOTE)
          inString = false;
      } else if (byte === QUOTE) {
        inString = true;
      } else if (byte === OPEN_BRACE || byte === OPEN_BRACKET) {
        depth++;
      } else if (byte === CLOSE_BRACE || byte === CLOSE_BRACKET) {
        depth--;
        if (depth === 0) {
          parts.push(chunk.subarray(from, i + 1));
          return concat(parts);
        }
      }
    }
    if (started)
      parts.push(chunk.subarray(from));
    consumed += chunk.length;
  }
}
function parse(bytes) {
  let text;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch (cause) {
    throw inputError("stdin is not valid UTF-8", cause);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch (cause) {
    throw inputError(`stdin is not valid JSON: ${describe(cause)}`, cause);
  }
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw inputError("stdin is not a JSON object");
  }
  return value;
}
function concat(parts) {
  if (parts.length === 1)
    return parts[0];
  let length = 0;
  for (const part of parts)
    length += part.length;
  const out = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}
function describe(cause) {
  return cause instanceof Error ? cause.message : String(cause);
}

// node_modules/@getty/agent-bun-runtime/dist/output.js
import { writeSync } from "fs";
async function writeFd(fd, bytes) {
  let offset = 0;
  let wait = 1;
  while (offset < bytes.byteLength) {
    let written = 0;
    try {
      written = writeSync(fd, bytes, offset, bytes.byteLength - offset);
    } catch (error) {
      if (error.code !== "EAGAIN")
        throw error;
    }
    if (written > 0) {
      offset += written;
      wait = 1;
    } else {
      await Bun.sleep(wait);
      wait = Math.min(wait * 2, 50);
    }
  }
}
async function writeStdout(bytes) {
  await writeFd(1, bytes);
}
async function writeOutput(output, write = writeStdout) {
  if (output.byteLength === 0)
    return;
  await write(output);
}

// node_modules/@getty/agent-bun-runtime/dist/main.js
var encoder = new TextEncoder;
async function main(options) {
  const writeError = options.stderr ?? writeStderr;
  const policy = options.onFailure ?? "open";
  if (policy !== "open" && policy !== "closed" && policy !== "silent") {
    await report(writeError, new AgentRuntimeError("INTERNAL_ERROR", "input", `main(): onFailure must be "open", "closed" or "silent", got ${describeValue(policy)}`));
    return 1;
  }
  const failed = policy === "closed" ? 2 : policy === "silent" ? 0 : 1;
  let output;
  try {
    output = await respond(options);
  } catch (error) {
    await report(writeError, error);
    return failed;
  }
  try {
    await writeOutput(output, options.stdout ?? writeStdout);
  } catch (cause) {
    await report(writeError, new AgentRuntimeError("OUTPUT_FAILED", "output", `stdout could not be written: ${describe2(cause)}`, { cause }));
    return failed;
  }
  return 0;
}
async function respond(options) {
  const codec = codecImplementation(options.codec);
  const input = await step("input", () => readJsonObject(options.stdin ?? Bun.stdin.stream(), options.maxInputBytes === undefined ? {} : { maxBytes: options.maxInputBytes }));
  const invocation = await step("decode", () => codec.decode(input, { processCwd: options.cwd ?? process.cwd() }));
  const context = Object.freeze({ invocation, env: options.env ?? process.env });
  const effects = validateEffects(await step("handler", () => options.handler(context)));
  const text = await step("encode", () => {
    const encoded = codec.encode(effects, invocation);
    if (typeof encoded !== "string")
      throw new Error("the codec returned no string");
    if (encoded === "" && effects[0]?.kind !== "no-decision") {
      throw new Error(`the codec returned no output for ${effects.map(({ kind }) => kind).join(", ")}`);
    }
    return encoded;
  });
  return encoder.encode(text);
}
async function step(stage, run) {
  try {
    return await run();
  } catch (error) {
    if (error instanceof AgentRuntimeError)
      throw error;
    const code = stage === "handler" ? "HANDLER_FAILED" : "INTERNAL_ERROR";
    const message = stage === "handler" ? describe2(error) : `${stage} failed: ${describe2(error)}`;
    throw new AgentRuntimeError(code, stage, message, { cause: error });
  }
}
async function report(writeError, error) {
  const typed = error instanceof AgentRuntimeError ? error : new AgentRuntimeError("INTERNAL_ERROR", "input", describe2(error), { cause: error });
  const line = `agent-bun-runtime: ${typed.code}: ${typed.message.replace(/[\r\n]+/g, " ")}
`;
  try {
    await writeError(line);
  } catch {}
}
async function writeStderr(text) {
  await writeFd(2, new TextEncoder().encode(text));
}
function describeValue(value) {
  if (typeof value === "string")
    return JSON.stringify(value);
  if (value === null)
    return "null";
  return typeof value === "object" ? "an object" : String(value);
}
function describe2(value) {
  if (value instanceof Error)
    return value.message || value.name;
  return String(value);
}
// node_modules/@getty/agent-bun-runtime/dist/claude-code.js
var LIFTED_COMMON = ["session_id", "cwd"];
var EVENTS = {
  SessionStart: {
    placement: "session-start-input"
  },
  UserPromptSubmit: {
    placement: "prompt-input"
  },
  PreToolUse: {
    placement: "tool-result",
    tool: true
  },
  PostToolUse: {
    placement: "tool-result",
    tool: true
  },
  CwdChanged: {},
  PreCompact: {
    instructions: true
  },
  PostToolBatch: {
    placement: "tool-batch-result"
  }
};
var HOST = { kind: "claude-code", surface: "command-hook" };
function isClaudeCodeEvent(name) {
  return Object.hasOwn(EVENTS, name);
}
function typeName(value) {
  if (value === null)
    return "null";
  if (Array.isArray(value))
    return "an array";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
function inputInvalid(message) {
  return new AgentRuntimeError("HOOK_INPUT_INVALID", "decode", message);
}
function unsupported2(message) {
  return new AgentRuntimeError("HOOK_EFFECT_UNSUPPORTED", "encode", message);
}
function checkString(input, key, event) {
  const value = input[key];
  if (value === undefined || typeof value === "string")
    return;
  throw inputInvalid(`Claude Code ${event} input: ${key} is ${typeName(value)}, expected a string`);
}
function stringField(input, key) {
  const value = input[key];
  return typeof value === "string" ? value : undefined;
}
var claudeCode = defineCodec("claude-code", {
  decode(input, { processCwd }) {
    const event = input.hook_event_name;
    if (typeof event !== "string") {
      throw inputInvalid(`Claude Code input: hook_event_name is ${typeName(event)}, expected a string`);
    }
    if (!isClaudeCodeEvent(event))
      return decodeGenericEvent(HOST, event, input, { processCwd });
    const rule = EVENTS[event];
    for (const key of LIFTED_COMMON)
      checkString(input, key, event);
    if (rule.tool === true)
      checkString(input, "tool_name", event);
    const toolName = stringField(input, "tool_name");
    const tool = rule.tool === true && toolName !== undefined && input.tool_input !== undefined ? { name: toolName, input: input.tool_input } : undefined;
    return createInvocation({
      host: HOST,
      nativeEvent: event,
      processCwd,
      hostWorkingDirectory: stringField(input, "cwd"),
      hostSessionId: stringField(input, "session_id"),
      tool,
      nativeInput: input
    });
  },
  encode(effects, invocation) {
    if (effects.length === 1 && effects[0]?.kind === "no-decision")
      return "";
    const event = invocation.event.nativeName;
    if (!isClaudeCodeEvent(event)) {
      throw unsupported2(`the Claude Code codec has no rules for event ${JSON.stringify(event)}: only no-decision`);
    }
    if (EVENTS[event].instructions === true)
      return encodeInstructions(event, effects);
    let systemMessage;
    let additionalContext;
    let permission;
    let updatedInput;
    for (const effect of effects) {
      switch (effect.kind) {
        case "notify-user":
          systemMessage = effect.text;
          break;
        case "add-context": {
          const placement = EVENTS[event].placement;
          if (placement === undefined) {
            throw unsupported2(`Claude Code ${event} cannot deliver add-context`);
          }
          if (effect.placement !== placement) {
            throw unsupported2(`Claude Code ${event} cannot deliver add-context at placement ${JSON.stringify(effect.placement)}, only ${placement}`);
          }
          additionalContext = effect.text;
          break;
        }
        case "tool-permission":
          if (event !== "PreToolUse")
            throw unsupported2(`Claude Code ${event} cannot deliver tool-permission`);
          permission = effect;
          break;
        case "tool-input":
          if (event !== "PreToolUse")
            throw unsupported2(`Claude Code ${event} cannot deliver tool-input`);
          updatedInput = effect.input;
          break;
        case "compaction-instructions":
          throw unsupported2(`Claude Code ${event} cannot deliver compaction-instructions, only PreCompact`);
        default: {
          const kind = effect.kind;
          throw unsupported2(`Claude Code ${event} cannot deliver effect ${JSON.stringify(kind)} in this list`);
        }
      }
    }
    if (permission?.decision === "deny" && updatedInput !== undefined) {
      throw unsupported2(`Claude Code ${event} cannot deliver tool-input with a tool-permission deny`);
    }
    const specific = {};
    if (permission !== undefined) {
      specific.permissionDecision = permission.decision;
      if (permission.reason !== undefined)
        specific.permissionDecisionReason = permission.reason;
    }
    if (updatedInput !== undefined)
      specific.updatedInput = updatedInput;
    if (additionalContext !== undefined)
      specific.additionalContext = additionalContext;
    const output = {};
    if (systemMessage !== undefined)
      output.systemMessage = systemMessage;
    if (Object.keys(specific).length > 0)
      output.hookSpecificOutput = { hookEventName: event, ...specific };
    if (Object.keys(output).length === 0)
      throw unsupported2("the Claude Code codec received no effect to deliver");
    return `${JSON.stringify(output)}
`;
  }
});
function encodeInstructions(event, effects) {
  for (const effect of effects) {
    if (effect.kind === "compaction-instructions")
      continue;
    throw unsupported2(`Claude Code ${event} cannot deliver effect ${JSON.stringify(effect.kind)}: its stdout is plain text for the compaction summary, where hook JSON lands verbatim, and only compaction-instructions, alone, encodes`);
  }
  const effect = effects[0];
  if (effects.length !== 1 || effect?.kind !== "compaction-instructions") {
    throw unsupported2(`Claude Code ${event} cannot deliver compaction-instructions beside another effect`);
  }
  const trimmed = effect.text.trim();
  if (trimmed === "") {
    throw unsupported2(`Claude Code ${event} cannot deliver compaction-instructions that are only white space: Claude Code drops them`);
  }
  if (trimmed.startsWith("{")) {
    throw unsupported2(`Claude Code ${event} cannot deliver compaction-instructions that start with "{": Claude Code may read such stdout as hook JSON`);
  }
  return `${effect.text}
`;
}

// node_modules/@getty/agent-bun-runtime/dist/codex.js
var EVENTS2 = {
  SessionStart: {
    lifts: [],
    placement: "session-start-input"
  },
  SubagentStart: {
    lifts: ["turn_id"],
    placement: "subagent-input"
  },
  UserPromptSubmit: {
    lifts: ["turn_id"],
    placement: "prompt-input"
  },
  PreToolUse: {
    lifts: ["turn_id", "tool_name"],
    placement: "tool-result"
  },
  PostToolUse: {
    lifts: ["turn_id", "tool_name"],
    placement: "tool-result"
  }
};
var COMMAND_TOOLS = ["Bash", "apply_patch"];
var HOST2 = { kind: "codex", surface: "command-hook" };
var LONE_SURROGATE = /\p{Cs}/u;
var RUST_BLANK = /^\p{White_Space}*$/u;
function isCodexEvent(name) {
  return Object.hasOwn(EVENTS2, name);
}
function typeName2(value) {
  if (value === null)
    return "null";
  if (Array.isArray(value))
    return "an array";
  return typeof value === "object" ? "an object" : `a ${typeof value}`;
}
function inputInvalid2(message) {
  return new AgentRuntimeError("HOOK_INPUT_INVALID", "decode", message);
}
function unsupported3(message) {
  return new AgentRuntimeError("HOOK_EFFECT_UNSUPPORTED", "encode", message);
}
function stringField2(input, key) {
  const value = input[key];
  return typeof value === "string" ? value : undefined;
}
function hasLoneSurrogate(value) {
  if (typeof value === "string")
    return LONE_SURROGATE.test(value);
  if (typeof value !== "object" || value === null)
    return false;
  if (Array.isArray(value))
    return value.some(hasLoneSurrogate);
  return Object.entries(value).some(([key, child]) => LONE_SURROGATE.test(key) || hasLoneSurrogate(child));
}
var codex = defineCodec("codex", {
  decode(input, { processCwd }) {
    const event = input.hook_event_name;
    if (typeof event !== "string") {
      throw inputInvalid2(`Codex input: hook_event_name is ${typeName2(event)}, expected a string`);
    }
    if (!isCodexEvent(event))
      return decodeGenericEvent(HOST2, event, input, { processCwd });
    const lifts = EVENTS2[event].lifts;
    for (const key of ["session_id", "cwd", ...lifts]) {
      const value = input[key];
      if (value === undefined || typeof value === "string")
        continue;
      throw inputInvalid2(`Codex ${event} input: ${key} is ${typeName2(value)}, expected a string`);
    }
    const toolName = stringField2(input, "tool_name");
    const hasTool = lifts.includes("tool_name") && toolName !== undefined && input.tool_input !== undefined;
    return createInvocation({
      host: HOST2,
      nativeEvent: event,
      processCwd,
      hostWorkingDirectory: stringField2(input, "cwd"),
      hostSessionId: stringField2(input, "session_id"),
      hostTurnId: lifts.includes("turn_id") ? stringField2(input, "turn_id") : undefined,
      tool: hasTool ? { name: toolName, input: input.tool_input } : undefined,
      nativeInput: input
    });
  },
  encode(effects, invocation) {
    const event = invocation.event.nativeName;
    if (effects.every((effect) => effect.kind === "no-decision"))
      return "";
    if (!isCodexEvent(event)) {
      throw unsupported3(`the Codex codec has no rules for event ${JSON.stringify(event)}: only no-decision`);
    }
    const kinds = effects.map((effect) => effect.kind);
    if (event === "PreToolUse" && kinds.includes("tool-permission") && kinds.includes("tool-input")) {
      throw unsupported3("Codex PreToolUse cannot deliver tool-permission and tool-input together: Codex fails the hook on updatedInput beside deny, and its allow beside updatedInput grants nothing");
    }
    let specific;
    let context;
    let systemMessage;
    for (const effect of effects) {
      switch (effect.kind) {
        case "no-decision":
          break;
        case "notify-user":
          if (LONE_SURROGATE.test(effect.text)) {
            throw unsupported3(`Codex ${event} cannot deliver notify-user text with an unpaired UTF-16 surrogate`);
          }
          systemMessage = effect.text;
          break;
        case "add-context":
          context = encodeContext(event, effect);
          break;
        case "tool-permission":
          if (event !== "PreToolUse")
            throw unsupported3(`Codex ${event} cannot deliver tool-permission, only PreToolUse`);
          specific = encodePermission(effect);
          break;
        case "tool-input":
          if (event !== "PreToolUse")
            throw unsupported3(`Codex ${event} cannot deliver tool-input, only PreToolUse`);
          specific = encodeToolInput(effect, invocation);
          break;
        default: {
          const kind = effect.kind;
          throw unsupported3(`Codex ${event} cannot deliver effect ${JSON.stringify(kind)}`);
        }
      }
    }
    const output = {};
    if (specific !== undefined || context !== undefined) {
      output.hookSpecificOutput = { hookEventName: event, ...specific, ...context };
    }
    if (systemMessage !== undefined)
      output.systemMessage = systemMessage;
    return `${JSON.stringify(output)}
`;
  }
});
function encodeContext(event, effect) {
  const placement = EVENTS2[event].placement;
  if (effect.placement !== placement) {
    const only = placement === undefined ? "it has no placement" : `only ${placement}`;
    throw unsupported3(`Codex ${event} cannot deliver add-context at placement ${JSON.stringify(effect.placement)}, ${only}`);
  }
  if (LONE_SURROGATE.test(effect.text)) {
    throw unsupported3(`Codex ${event} cannot deliver add-context text with an unpaired UTF-16 surrogate`);
  }
  return { additionalContext: effect.text };
}
function encodePermission(effect) {
  if (effect.decision !== "deny") {
    throw unsupported3(`Codex PreToolUse cannot deliver tool-permission ${JSON.stringify(effect.decision)}: Codex rejects allow and ask, only deny`);
  }
  const reason = effect.reason ?? "";
  if (RUST_BLANK.test(reason)) {
    throw unsupported3("Codex PreToolUse cannot deliver a deny whose reason is only white space");
  }
  if (LONE_SURROGATE.test(reason)) {
    throw unsupported3("Codex PreToolUse cannot deliver a deny reason with an unpaired UTF-16 surrogate");
  }
  return { permissionDecision: "deny", permissionDecisionReason: reason };
}
function encodeToolInput(effect, invocation) {
  const tool = invocation.tool;
  if (tool === undefined) {
    throw unsupported3("Codex PreToolUse cannot deliver tool-input without tool_name and tool_input in the input");
  }
  const input = effect.input;
  if (COMMAND_TOOLS.includes(tool.name)) {
    const keys = Object.keys(input);
    if (keys.length !== 1 || keys[0] !== "command" || typeof input.command !== "string") {
      throw unsupported3(`Codex PreToolUse cannot deliver tool-input for ${tool.name} other than exactly { command: string }: Codex reads nothing else`);
    }
  }
  if (hasLoneSurrogate(input)) {
    throw unsupported3("Codex PreToolUse cannot deliver tool-input with an unpaired UTF-16 surrogate in a key or string");
  }
  return { permissionDecision: "allow", updatedInput: input };
}

// src/cli.ts
import { realpathSync as realpathSync3 } from "fs";
import { createInterface } from "readline/promises";
import os2 from "os";
import { fileURLToPath as fileURLToPath2 } from "url";
import { isAbsolute as isAbsolute5, join as join18, resolve as resolve2 } from "path";

// src/fsutil.ts
import { createHash } from "crypto";
import { lstatSync, mkdirSync, readlinkSync, realpathSync, renameSync, statSync, writeFileSync, rmSync } from "fs";
import { basename, dirname, isAbsolute, join, resolve, sep } from "path";
function claudeConfigDirOf(home, injected) {
  return injected || process.env.CLAUDE_CONFIG_DIR || join(home, ".claude");
}
function toPosix(p) {
  return sep === "/" ? p : p.split(sep).join("/");
}
function innerSegments(entry) {
  if (isAbsolute(entry) || entry.startsWith("/") || entry.startsWith("\\"))
    return "absolute";
  const segments = entry.split(/[\\/]/).filter((s) => s !== "" && s !== ".");
  if (segments.includes(".."))
    return "dotdot";
  return segments.length === 0 ? "root" : segments;
}
function hashBuffer(buf) {
  return "sha256:" + createHash("sha256").update(buf).digest("hex");
}
function isExecutable(mode) {
  return (mode & 64) !== 0;
}
function executableMatches(mode, executable, platform = process.platform) {
  return platform === "win32" || isExecutable(mode) === executable;
}
function atomicWrite(path, data, executable = false) {
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  const tmp = join(dir, `.skilletor-tmp-${process.pid}-${Math.random().toString(36).slice(2)}`);
  try {
    writeFileSync(tmp, data, { mode: executable ? 511 : 438 });
    renameSync(tmp, path);
  } catch (err) {
    rmSync(tmp, { force: true });
    throw err;
  }
}
function realOrResolved(path) {
  try {
    return process.platform === "win32" ? realpathSync.native(path) : realpathSync(path);
  } catch {
    return resolve(path);
  }
}
function samePath(a, b) {
  return realOrResolved(a) === realOrResolved(b);
}
function fileTarget(path) {
  let p = resolve(path);
  for (let hops = 0;hops < 40; hops++) {
    try {
      return realpathSync(p);
    } catch {}
    try {
      if (!lstatSync(p).isSymbolicLink())
        break;
      p = resolve(dirname(p), readlinkSync(p));
    } catch {
      break;
    }
  }
  return join(realOrResolved(dirname(p)), basename(p));
}
function sameFile(a, b) {
  if (fileTarget(a) === fileTarget(b))
    return true;
  try {
    const sa = statSync(a);
    const sb = statSync(b);
    return sa.dev === sb.dev && sa.ino === sb.ino;
  } catch {
    return false;
  }
}
function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch (err) {
    if (!(err instanceof SyntaxError))
      throw err;
    const at = jsonErrorAt(text);
    if (at < 0)
      throw new SyntaxError("not valid JSON");
    if (at >= text.length)
      throw new SyntaxError("unexpected end of input");
    const before = text.slice(0, at);
    const line = before.split(`
`).length;
    const column = at - before.lastIndexOf(`
`);
    throw new SyntaxError(`unexpected '${String.fromCodePoint(text.codePointAt(at))}' at line ${line} column ${column}`);
  }
}
function jsonErrorAt(text) {
  let i = 0;
  const fail = () => {
    throw i;
  };
  const ws = () => {
    while (i < text.length && ` 	
\r`.includes(text[i]))
      i++;
  };
  const digits = () => {
    if (!(text[i] >= "0" && text[i] <= "9"))
      fail();
    while (text[i] >= "0" && text[i] <= "9")
      i++;
  };
  const string = () => {
    i++;
    for (;; ) {
      if (i >= text.length)
        fail();
      const c = text[i];
      if (c === '"')
        return void i++;
      if (c === "\\") {
        i++;
        if (text[i] !== undefined && '"\\/bfnrt'.includes(text[i]))
          i++;
        else if (text[i] === "u") {
          i++;
          for (let k = 0;k < 4; k++) {
            if (!/^[0-9a-fA-F]$/.test(text[i] ?? ""))
              fail();
            i++;
          }
        } else
          fail();
      } else if (c < " ")
        fail();
      else
        i++;
    }
  };
  const value = () => {
    ws();
    const c = text[i];
    if (c === "{" || c === "[") {
      const close = c === "{" ? "}" : "]";
      i++;
      ws();
      if (text[i] === close)
        return void i++;
      for (;; ) {
        if (close === "}") {
          ws();
          if (text[i] !== '"')
            fail();
          string();
          ws();
          if (text[i] !== ":")
            fail();
          i++;
        }
        value();
        ws();
        if (text[i] === ",")
          i++;
        else if (text[i] === close)
          return void i++;
        else
          fail();
      }
    }
    if (c === '"')
      return string();
    if (c === "-" || c !== undefined && c >= "0" && c <= "9") {
      if (text[i] === "-")
        i++;
      if (text[i] === "0")
        i++;
      else
        digits();
      if (text[i] === ".") {
        i++;
        digits();
      }
      if (text[i] === "e" || text[i] === "E") {
        i++;
        if (text[i] === "+" || text[i] === "-")
          i++;
        digits();
      }
      return;
    }
    for (const word of ["true", "false", "null"]) {
      if (c === word[0]) {
        for (const ch of word) {
          if (text[i] !== ch)
            fail();
          i++;
        }
        return;
      }
    }
    fail();
  };
  try {
    value();
    ws();
    if (i < text.length)
      fail();
    return -1;
  } catch (at) {
    if (typeof at !== "number")
      throw at;
    return at;
  }
}

// src/engine.ts
import { execFileSync as execFileSync2 } from "child_process";
import os, { hostname as hostname2, platform } from "os";
import { existsSync as existsSync11, readFileSync as readFileSync12, realpathSync as realpathSync2, rmSync as rmSync7, statSync as statSync5 } from "fs";
import { basename as basename4, dirname as dirname5, isAbsolute as isAbsolute3, join as join15, relative as relative4, resolve as resolvePath6, sep as sep5 } from "path";

// src/config.ts
import { existsSync, readFileSync } from "fs";
import { join as join2, resolve as resolvePath } from "path";
var ITEM_TYPES = ["skill", "agent", "rule"];
var INSTALL_KEYS = { skills: "skill", agents: "agent", rules: "rule" };
var HARNESSES = ["claude", "codex", "hermes"];
var WILDCARD = "*";
function nameKey(name) {
  return name.toLowerCase();
}

class ConfigError extends Error {
  name = "ConfigError";
}
var SOURCE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
var SOURCE_NAME_RULE = 'ASCII letters, digits, ".", "_" and "-", starting with a letter or digit';
function isSourceName(name) {
  return SOURCE_NAME.test(name);
}
var BACKEND_KINDS = ["git", "url", "local"];
var ALLOWED_KEYS = new Set(["sources", "install", "vars", "gitignore", "claudeSettings", "checkInterval", "targets", "keepLocalEdits"]);
var DEFAULT_KEEP_LOCAL_EDITS = ["hermes"];
var SOURCE_KEYS = new Set(["git", "ref", "url", "local", "path"]);
function readConfigFile(path) {
  let text;
  try {
    text = readFileSync(path, "utf8");
  } catch (err) {
    if (err.code === "ENOENT")
      return {};
    throw new ConfigError(`${path}: cannot read config (${err.message})`);
  }
  let value;
  try {
    value = parseJson(text);
  } catch (err) {
    throw new ConfigError(`${path}: invalid JSON (${err.message})`);
  }
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError(`${path}: top level must be a JSON object`);
  }
  validateKeys(value, path);
  return value;
}
function validateKeys(obj, path) {
  for (const key of Object.keys(obj)) {
    if (!ALLOWED_KEYS.has(key)) {
      throw new ConfigError(`${path}: unknown key "${key}" (allowed: ${[...ALLOWED_KEYS].join(", ")})`);
    }
  }
}
function asObject(value, path, where) {
  if (value === undefined)
    return {};
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new ConfigError(`${path}: ${where} must be an object`);
  }
  return value;
}
function parseSources(obj, path, origin, unchecked) {
  const sources = new Map;
  const raw = asObject(obj.sources, path, "sources");
  for (const [name, def] of Object.entries(raw)) {
    if (name === unchecked) {
      sources.set(name, { name, origins: {} });
      continue;
    }
    if (!isSourceName(name)) {
      throw new ConfigError(`${path}: source name ${JSON.stringify(name)} is not valid (${SOURCE_NAME_RULE})`);
    }
    const src = Object.assign({ name, origins: {} }, sourceFields(def, `${path}: sources.${name}`, false));
    for (const kind of BACKEND_KINDS)
      if (src[kind] !== undefined)
        src.origins[kind] = origin;
    sources.set(name, src);
  }
  return sources;
}
function sourceFields(def, at, needsBackend = true) {
  if (def === null || typeof def !== "object" || Array.isArray(def))
    throw new ConfigError(`${at} must be an object`);
  const d = def;
  for (const key of Object.keys(d)) {
    if (!SOURCE_KEYS.has(key)) {
      throw new ConfigError(`${at}: unknown key "${key}"`);
    }
  }
  const src = {};
  if (d.git !== undefined)
    src.git = gitField(stringField3(d.git, "git", at), "git", at);
  if (d.ref !== undefined && d.ref !== null)
    src.ref = gitField(stringField3(d.ref, "ref", at), "ref", at);
  if (d.local !== undefined)
    src.local = stringField3(d.local, "local", at);
  if (d.url !== undefined) {
    if (typeof d.url !== "string" || !d.url.startsWith("https://")) {
      throw new ConfigError(`${at}.url ${JSON.stringify(d.url)} must be an https:// URL`);
    }
    src.url = d.url;
  }
  if (d.path !== undefined)
    src.path = pathField(d.path, at);
  if (needsBackend && !hasBackend(src))
    throw new ConfigError(`${at} needs one of "git", "url" or "local"`);
  return src;
}
function hasBackend(src) {
  return src.git !== undefined || src.url !== undefined || src.local !== undefined;
}
function pathList(path) {
  return typeof path === "string" ? [path] : path;
}
function pathField(value, at) {
  const where = `${at}.path`;
  const omit = ` (omit "path" for the default layout)`;
  if (typeof value !== "string" && !Array.isArray(value)) {
    throw new ConfigError(`${where} ${JSON.stringify(value)} must be a string or an array of strings`);
  }
  if (value.length === 0)
    throw new ConfigError(`${where} ${JSON.stringify(value)} must not be empty${omit}`);
  pathList(value).forEach((entry, i) => {
    const w = `${where}${Array.isArray(value) ? `[${i}]` : ""} ${JSON.stringify(entry)}`;
    if (typeof entry !== "string")
      throw new ConfigError(`${w} must be a string`);
    if (entry === "")
      throw new ConfigError(`${w} must not be empty`);
    const segments = innerSegments(entry);
    if (segments === "absolute")
      throw new ConfigError(`${w} must not be absolute (it is relative to the source root)`);
    if (segments === "dotdot")
      throw new ConfigError(`${w} must not contain ".."`);
    if (segments === "root")
      throw new ConfigError(`${w} must not be the source root (name the directories its skills lie in)`);
  });
  return value;
}
function stringField3(value, key, at) {
  const where = `${at}.${key} ${JSON.stringify(value)}`;
  if (typeof value !== "string")
    throw new ConfigError(`${where} must be a string`);
  if (value === "")
    throw new ConfigError(`${where} must not be empty${key === "ref" ? ` (omit "ref" for the remote's HEAD)` : ""}`);
  return value;
}
var NOT_IN_REF = /[\x00-\x20\x7f~^:?*[\\]|\.\.|@\{/;
function gitField(value, key, at) {
  const where = `${at}.${key} ${JSON.stringify(value)}`;
  if (value.startsWith("-"))
    throw new ConfigError(`${where} must not start with "-" (git would read it as an option)`);
  if (key === "ref" && NOT_IN_REF.test(value)) {
    throw new ConfigError(`${where} is not a git ref name (no whitespace, control characters, ~ ^ : ? * [ \\, ".." or "@{")`);
  }
  return value;
}
function mergeSource(base, incoming, unsetRef = false) {
  const merged = { ...base ?? incoming, origins: { ...base?.origins } };
  if (incoming.ref !== undefined)
    merged.ref = incoming.ref;
  else if (unsetRef)
    delete merged.ref;
  if (incoming.path !== undefined)
    merged.path = incoming.path;
  for (const kind of BACKEND_KINDS) {
    if (incoming[kind] === undefined)
      continue;
    merged[kind] = incoming[kind];
    merged.origins[kind] = incoming.origins[kind];
  }
  return merged;
}
var BUNDLES_KEY = "bundles";
function parseInstall(obj, path, scope, known, overrides = new Set) {
  const install = asObject(obj.install, path, "install");
  for (const key of Object.keys(install)) {
    if (!Object.hasOwn(INSTALL_KEYS, key) && key !== BUNDLES_KEY) {
      throw new ConfigError(`${path}: install.${key} is not a valid type (skills, agents, rules, bundles)`);
    }
  }
  const items = [];
  const wildcards = [];
  const seen = new Map;
  for (const [key, type] of Object.entries(INSTALL_KEYS)) {
    const list = install[key];
    if (list === undefined)
      continue;
    if (!Array.isArray(list))
      throw new ConfigError(`${path}: install.${key} must be an array`);
    list.forEach((value, i) => {
      const where = `install.${key}[${i}]`;
      if (typeof value !== "string" && !isEntryObject(value)) {
        throw new ConfigError(`${path}: ${where} must be a string or an object`);
      }
      const item = typeof value === "string" ? parseEntry(value, type, path, where) : parseIntoEntry(value, type, path, where, scope);
      const entry = item.raw;
      if (overrides.has(item.source))
        throw new ConfigError(overrideUse(path, entry, item.source));
      if (!known.has(item.source)) {
        throw new ConfigError(`${path}: ${scope} install "${entry}" references unknown source "${item.source}"`);
      }
      const targetKey = seenKey(item);
      const prev = seen.get(targetKey);
      if (prev !== undefined) {
        throw new ConfigError(`${path}: duplicate ${item.type} target "${item.name}" declared as ${prev} and ${entry}`);
      }
      seen.set(targetKey, entry);
      if (item.name.includes(WILDCARD)) {
        wildcards.push({ type: item.type, source: item.source, pattern: item.name, raw: entry });
      } else {
        items.push(item);
      }
    });
  }
  return { install: items, wildcards, bundles: parseBundles(install[BUNDLES_KEY], path, scope, known, overrides) };
}
function overrideUse(path, entry, source) {
  return `${path}: user install "${entry}" references source "${source}", which has no "git", "url" or "local" ` + `in this file (user-scope items are built from the user config's sources alone)`;
}
function parseBundles(list, path, scope, known, overrides) {
  if (list === undefined)
    return [];
  if (!Array.isArray(list))
    throw new ConfigError(`${path}: install.${BUNDLES_KEY} must be an array`);
  const out = [];
  list.forEach((entry, i) => {
    const where = `install.${BUNDLES_KEY}[${i}]`;
    if (typeof entry !== "string")
      throw new ConfigError(`${path}: ${where} must be a string`);
    const b = parseBundleEntry(entry, path, where);
    if (overrides.has(b.source))
      throw new ConfigError(overrideUse(path, entry, b.source));
    if (!known.has(b.source)) {
      throw new ConfigError(`${path}: ${scope} install "${entry}" references unknown source "${b.source}"`);
    }
    out.push(b);
  });
  return dedupeBundles(out, [], path);
}
function parseBundleEntry(entry, path, where) {
  const at = entry.lastIndexOf("@");
  if (at <= 0 || at === entry.length - 1) {
    throw new ConfigError(`${path}: ${where} "${entry}" must be name@source`);
  }
  let name = entry.slice(0, at);
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix !== "bundle") {
      throw new ConfigError(`${path}: ${where} "${entry}" declares type "${prefix}" but is under bundles`);
    }
    name = name.slice(colon + 1);
  }
  if (name.length === 0)
    throw new ConfigError(`${path}: ${where} "${entry}" has an empty name`);
  if (name.includes(WILDCARD)) {
    throw new ConfigError(`${path}: ${where} "${entry}": patterns over bundle names are not supported`);
  }
  return { name, source: entry.slice(at + 1), raw: entry };
}
function dedupeBundles(a, b, path) {
  const seen = new Map;
  for (const x of [...a, ...b]) {
    const prev = seen.get(`${x.name}@${x.source}`);
    if (prev !== undefined) {
      throw new ConfigError(`${path}: duplicate bundle "${x.name}@${x.source}" declared as ${prev} and ${x.raw}`);
    }
    seen.set(`${x.name}@${x.source}`, x.raw);
  }
  return [...a, ...b];
}
function seenKey(item) {
  return item.name.includes(WILDCARD) ? `${item.type}/${item.name}@${item.source}` : `${item.type}/${nameKey(item.name)}`;
}
function isEntryObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
var INTO_VALUES = ["plugin"];
function parseIntoEntry(obj, type, path, where, scope) {
  for (const key of Object.keys(obj)) {
    if (key !== type && key !== "into") {
      throw new ConfigError(`${path}: ${where} has unknown key "${key}" (allowed: ${type}, into)`);
    }
  }
  if (type !== "skill") {
    throw new ConfigError(`${path}: ${where}: an object entry installs a skill into the plugin; ${type}s install into their harness roots only`);
  }
  const value = obj[type];
  if (typeof value !== "string")
    throw new ConfigError(`${path}: ${where}.${type} must be a string name@source`);
  if (!INTO_VALUES.includes(obj.into)) {
    throw new ConfigError(`${path}: ${where}.into ${JSON.stringify(obj.into)} must be ${INTO_VALUES.map((v) => `"${v}"`).join(" or ")}`);
  }
  if (scope !== "project") {
    throw new ConfigError(`${path}: ${where}: "into": "plugin" is project scope only (the plugin's skills directory lies in the project)`);
  }
  const item = parseEntry(value, type, path, `${where}.${type}`);
  if (item.name.includes(WILDCARD)) {
    throw new ConfigError(`${path}: ${where}.${type} "${value}": "into": "plugin" takes one name, no pattern`);
  }
  return { ...item, into: "plugin" };
}
var PLUGIN_MANIFEST = ".claude-plugin/plugin.json";
function pluginItemsRoot(projectDir) {
  const file = join2(projectDir, PLUGIN_MANIFEST);
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch (err) {
    const why = err.code === "ENOENT" ? "not found" : `cannot read (${err.message})`;
    throw new ConfigError(`${file}: ${why}; an install with "into": "plugin" needs the project's plugin manifest`);
  }
  let manifest;
  try {
    manifest = parseJson(text);
  } catch (err) {
    throw new ConfigError(`${file}: invalid JSON (${err.message})`);
  }
  if (!isEntryObject(manifest))
    throw new ConfigError(`${file}: top level must be a JSON object`);
  const skills = manifest.skills ?? "skills";
  const at = `${file}: "skills" ${JSON.stringify(skills)}`;
  if (typeof skills !== "string")
    throw new ConfigError(`${at} must be one path for an install with "into": "plugin"`);
  const segments = innerSegments(skills);
  if (!Array.isArray(segments))
    throw new ConfigError(`${at} must be a directory inside the project`);
  if (segments.at(-1) !== "skills") {
    throw new ConfigError(`${at}: an install with "into": "plugin" needs a skills directory named "skills"`);
  }
  return resolvePath(projectDir, ...segments.slice(0, -1));
}
function parseEntry(entry, type, path, where) {
  const at = entry.lastIndexOf("@");
  if (at <= 0 || at === entry.length - 1) {
    throw new ConfigError(`${path}: ${where} "${entry}" must be name@source`);
  }
  const source = entry.slice(at + 1);
  let name = entry.slice(0, at);
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix !== type) {
      throw new ConfigError(`${path}: ${where} "${entry}" declares type "${prefix}" but is under ${type}s`);
    }
    name = name.slice(colon + 1);
  }
  if (name.length === 0)
    throw new ConfigError(`${path}: ${where} "${entry}" has an empty name`);
  return { type, name, source, target: `${type}s/${name}`, raw: entry };
}
function mergeVars(...objs) {
  const out = {};
  for (const o of objs)
    if (o)
      Object.assign(out, o);
  return out;
}
function loadConfig(opts) {
  const userPath = join2(claudeConfigDirOf(opts.home, opts.claudeConfigDir), "skilletor.json");
  const user = readConfigFile(userPath);
  const hasProject = opts.projectDir !== undefined;
  const projectPath = hasProject ? join2(opts.projectDir, ".claude", "skilletor.json") : "";
  const localPath = hasProject ? join2(opts.projectDir, ".claude", "skilletor.local.json") : "";
  const project = hasProject ? readConfigFile(projectPath) : {};
  const local = hasProject ? readConfigFile(localPath) : {};
  for (const [obj, p] of [[project, projectPath], [local, localPath]]) {
    if (p && "checkInterval" in obj) {
      throw new ConfigError(`${p}: "checkInterval" is user-only`);
    }
  }
  const skip = (p) => opts.unchecked?.path === p ? opts.unchecked.name : undefined;
  const userSources = parseSources(user, userPath, "user", skip(userPath));
  const projectSources = hasProject ? parseSources(project, projectPath, "project", skip(projectPath)) : new Map;
  const localSources = hasProject ? parseSources(local, localPath, "user", skip(localPath)) : new Map;
  const nullRef = (obj, name) => obj.sources?.[name]?.ref === null;
  const sources = new Map;
  for (const [name, s] of projectSources)
    sources.set(name, mergeSource(undefined, s));
  for (const [name, s] of userSources)
    sources.set(name, mergeSource(sources.get(name), s, nullRef(user, name)));
  for (const [name, s] of localSources)
    sources.set(name, mergeSource(sources.get(name), s, nullRef(local, name)));
  for (const [name, s] of sources) {
    if (hasBackend(s))
      continue;
    const files = [[projectSources, projectPath], [userSources, userPath], [localSources, localPath]].filter(([m]) => m.has(name)).map(([, p]) => p);
    if (opts.unchecked?.name === name && files.includes(opts.unchecked.path))
      continue;
    throw new ConfigError(`${files.join(" and ")}: sources.${name} needs one of "git", "url" or "local"; ` + `${files.length === 1 ? "no other config file gives one" : "none of these files gives one"} ` + `(an entry without one only changes "ref" or "path" of a source another file defines)`);
  }
  const overrides = new Set;
  for (const [name, s] of userSources) {
    if (hasBackend(s) || skip(userPath) === name)
      continue;
    overrides.add(name);
    userSources.delete(name);
  }
  const checkInterval = numberOr(user.checkInterval, 1800, userPath, "checkInterval");
  const userInstall = parseInstall(user, userPath, "user", userSources, overrides);
  const userScope = {
    scope: "user",
    install: userInstall.install,
    wildcards: userInstall.wildcards,
    bundles: userInstall.bundles,
    vars: mergeVars(asObject(user.vars, userPath, "vars")),
    gitignore: boolOr(user.gitignore, true, userPath, "gitignore"),
    claudeSettings: boolOr(user.claudeSettings, true, userPath, "claudeSettings"),
    keepLocalEdits: keepLocalEditsOf(user.keepLocalEdits, userPath) ?? [...DEFAULT_KEEP_LOCAL_EDITS]
  };
  const userTargets = targetsOf(user.targets, userPath);
  if (userTargets)
    userScope.targets = userTargets;
  let projectScope;
  if (hasProject) {
    const projectInstall = parseInstall(project, projectPath, "project", sources);
    const localInstall = parseInstall(local, localPath, "project", sources);
    projectScope = {
      scope: "project",
      install: dedupeAcross(projectInstall.install, localInstall.install, projectPath),
      wildcards: dedupeWildcards(projectInstall.wildcards, localInstall.wildcards, projectPath),
      bundles: dedupeBundles(projectInstall.bundles, localInstall.bundles, projectPath),
      vars: mergeVars(asObject(user.vars, userPath, "vars"), asObject(project.vars, projectPath, "vars"), asObject(local.vars, localPath, "vars")),
      gitignore: boolOr(local.gitignore ?? project.gitignore, true, projectPath, "gitignore"),
      claudeSettings: boolOr(local.claudeSettings, boolOr(project.claudeSettings, userScope.claudeSettings, projectPath, "claudeSettings"), localPath, "claudeSettings"),
      keepLocalEdits: keepLocalEditsOf(local.keepLocalEdits, localPath) ?? keepLocalEditsOf(project.keepLocalEdits, projectPath) ?? userScope.keepLocalEdits
    };
    if (projectScope.install.some((i) => i.into))
      pluginItemsRoot(opts.projectDir);
    const projectTargets = targetsOf(project.targets, projectPath);
    const localTargets = targetsOf(local.targets, localPath);
    if (localTargets ?? projectTargets)
      projectScope.targets = localTargets ?? projectTargets;
  }
  return { sources, checkInterval, user: userScope, project: projectScope, userSources };
}
function dedupeAcross(a, b, path) {
  const seen = new Map;
  const out = [];
  for (const item of [...a, ...b]) {
    const key = seenKey(item);
    const prev = seen.get(key);
    if (prev !== undefined) {
      throw new ConfigError(`${path}: duplicate ${item.type} target "${item.name}" declared as ${prev} and ${item.raw}`);
    }
    seen.set(key, item.raw);
    out.push(item);
  }
  return out;
}
function dedupeWildcards(a, b, path) {
  const seen = new Map;
  const out = [];
  for (const w of [...a, ...b]) {
    const key = seenKey({ type: w.type, name: w.pattern, source: w.source });
    const prev = seen.get(key);
    if (prev !== undefined) {
      throw new ConfigError(`${path}: duplicate ${w.type} wildcard for "${w.source}" declared as ${prev} and ${w.raw}`);
    }
    seen.set(key, w.raw);
    out.push(w);
  }
  return out;
}
function targetsOf(value, path) {
  if (value === undefined)
    return;
  const allowed = HARNESSES.join(", ");
  if (!Array.isArray(value) || value.length === 0) {
    throw new ConfigError(`${path}: "targets" must be a non-empty array (of ${allowed})`);
  }
  const out = [];
  for (const v of value) {
    if (typeof v !== "string" || !HARNESSES.includes(v)) {
      throw new ConfigError(`${path}: "targets" has unknown harness ${JSON.stringify(v)} (allowed: ${allowed})`);
    }
    if (out.includes(v))
      throw new ConfigError(`${path}: "targets" lists "${v}" twice`);
    out.push(v);
  }
  return out;
}
function keepLocalEditsOf(value, path) {
  if (value === undefined)
    return;
  if (value === true)
    return [...HARNESSES];
  if (value === false)
    return [];
  const allowed = HARNESSES.join(", ");
  if (!Array.isArray(value))
    throw new ConfigError(`${path}: "keepLocalEdits" must be true, false or an array of targets (${allowed})`);
  const out = [];
  for (const v of value) {
    if (typeof v !== "string" || !HARNESSES.includes(v)) {
      throw new ConfigError(`${path}: "keepLocalEdits" has unknown harness ${JSON.stringify(v)} (allowed: ${allowed})`);
    }
    if (out.includes(v))
      throw new ConfigError(`${path}: "keepLocalEdits" lists "${v}" twice`);
    out.push(v);
  }
  return out;
}
function numberOr(value, fallback, path, key) {
  if (value === undefined)
    return fallback;
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new ConfigError(`${path}: "${key}" must be a number`);
  }
  return value;
}
function boolOr(value, fallback, path, key) {
  if (value === undefined)
    return fallback;
  if (typeof value !== "boolean")
    throw new ConfigError(`${path}: "${key}" must be a boolean`);
  return value;
}
function loadRaw(path) {
  if (!existsSync(path))
    return {};
  try {
    const value = parseJson(readFileSync(path, "utf8"));
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("top level must be an object");
    }
    return value;
  } catch (err) {
    throw new ConfigError(`${path}: invalid JSON (${err.message})`);
  }
}
function saveRaw(path, cfg) {
  atomicWrite(path, JSON.stringify(cfg, null, 2) + `
`);
}
function sourceEntry(path, name) {
  const sources = asObject(loadRaw(path).sources, path, "sources");
  return Object.hasOwn(sources, name) ? sources[name] : undefined;
}
function addSource(path, name, def) {
  const cfg = loadRaw(path);
  const sources = cfg.sources ?? {};
  sources[name] = def;
  cfg.sources = sources;
  saveRaw(path, cfg);
}
function removeSource(path, name) {
  const cfg = loadRaw(path);
  const sources = cfg.sources;
  if (sources && name in sources) {
    delete sources[name];
    if (Object.keys(sources).length === 0)
      delete cfg.sources;
    saveRaw(path, cfg);
  }
}
var INSTALL_KEY = { skill: "skills", agent: "agents", rule: "rules" };
function entryText(e, type) {
  if (typeof e === "string")
    return e;
  const value = isEntryObject(e) ? e[type] : undefined;
  return typeof value === "string" ? value : undefined;
}
function addInstallEntry(path, type, entry) {
  const cfg = loadRaw(path);
  const install = cfg.install ?? {};
  const key = INSTALL_KEY[type];
  const list = Array.isArray(install[key]) ? install[key] : [];
  if (!list.some((e) => entryText(e, type) === entry))
    list.push(entry);
  install[key] = list;
  cfg.install = install;
  saveRaw(path, cfg);
}
function entryMatches(e, name, source) {
  const at = e.lastIndexOf("@");
  const eName = (at > 0 ? e.slice(0, at) : e).replace(/^[a-z]+:/, "");
  const eSource = at > 0 ? e.slice(at + 1) : undefined;
  const same = name.includes(WILDCARD) || eName.includes(WILDCARD) ? eName === name : nameKey(eName) === nameKey(name);
  return same && (source === undefined || eSource === source);
}
function findInstallEntries(path, name, source, type) {
  const install = loadRaw(path).install;
  if (!install)
    return [];
  const out = [];
  for (const t of type ? [type] : ITEM_TYPES) {
    const list = install[INSTALL_KEY[t]];
    if (!Array.isArray(list))
      continue;
    for (const e of list) {
      const text = entryText(e, t);
      if (text !== undefined && entryMatches(text, name, source))
        out.push({ type: t, entry: text });
    }
  }
  return out;
}
function removeInstallEntries(path, name, source, type) {
  const cfg = loadRaw(path);
  const install = cfg.install;
  if (!install)
    return 0;
  let removed = 0;
  for (const t of type ? [type] : ITEM_TYPES) {
    const key = INSTALL_KEY[t];
    const list = install[key];
    if (!Array.isArray(list))
      continue;
    const kept = list.filter((e) => {
      const text = entryText(e, t);
      const match = text !== undefined && entryMatches(text, name, source);
      if (match)
        removed++;
      return !match;
    });
    if (kept.length)
      install[key] = kept;
    else
      delete install[key];
  }
  if (Object.keys(install).length === 0)
    delete cfg.install;
  if (removed)
    saveRaw(path, cfg);
  return removed;
}
function findWildcardEntries(path, source, type) {
  const install = loadRaw(path).install;
  if (!install)
    return [];
  const out = [];
  for (const t of type ? [type] : ITEM_TYPES) {
    const list = install[INSTALL_KEY[t]];
    if (!Array.isArray(list))
      continue;
    for (const e of list) {
      if (typeof e !== "string")
        continue;
      const at = e.lastIndexOf("@");
      if (at <= 0 || e.slice(at + 1) !== source)
        continue;
      const pattern = e.slice(0, at).replace(/^[a-z]+:/, "");
      if (pattern.includes(WILDCARD))
        out.push({ type: t, entry: e, pattern });
    }
  }
  return out;
}
function bundleParts(e) {
  const at = e.lastIndexOf("@");
  if (at <= 0)
    return;
  return { name: e.slice(0, at).replace(/^bundle:/, ""), source: e.slice(at + 1) };
}
function bundleEntries(path) {
  const list = loadRaw(path).install?.[BUNDLES_KEY];
  if (!Array.isArray(list))
    return [];
  return list.flatMap((e) => {
    const p = typeof e === "string" ? bundleParts(e) : undefined;
    return p ? [{ ...p, entry: e }] : [];
  });
}
function addBundleEntry(path, entry) {
  const cfg = loadRaw(path);
  const install = cfg.install ?? {};
  const list = Array.isArray(install[BUNDLES_KEY]) ? install[BUNDLES_KEY] : [];
  const p = bundleParts(entry);
  if (!list.some((e) => {
    const q = bundleParts(e);
    return q?.name === p.name && q.source === p.source;
  }))
    list.push(entry);
  install[BUNDLES_KEY] = list;
  cfg.install = install;
  saveRaw(path, cfg);
}
function removeBundleEntries(path, name, source) {
  const cfg = loadRaw(path);
  const install = cfg.install;
  const list = install?.[BUNDLES_KEY];
  if (!install || !Array.isArray(list))
    return 0;
  const kept = list.filter((e) => {
    const p = typeof e === "string" ? bundleParts(e) : undefined;
    return !(p && p.name === name && p.source === source);
  });
  const removed = list.length - kept.length;
  if (!removed)
    return 0;
  if (kept.length)
    install[BUNDLES_KEY] = kept;
  else
    delete install[BUNDLES_KEY];
  if (Object.keys(install).length === 0)
    delete cfg.install;
  saveRaw(path, cfg);
  return removed;
}

// node_modules/@getty/agent-bun-runtime/dist/yaml.js
class ConfigError2 extends AgentRuntimeError {
  name = "ConfigError";
  file;
  line;
  column;
  path;
  reason;
  constructor(code, reason, where = {}, options) {
    super(code, "config", `${place(where)}${reason}`, options);
    this.reason = reason;
    if (where.file !== undefined)
      this.file = where.file;
    if (where.line !== undefined)
      this.line = where.line;
    if (where.column !== undefined)
      this.column = where.column;
    if (where.path !== undefined)
      this.path = where.path;
  }
}
function place(where) {
  let at = "";
  if (where.file !== undefined) {
    at = where.file;
    if (where.line !== undefined)
      at += `:${where.line}${where.column !== undefined ? `:${where.column}` : ""}`;
  } else if (where.line !== undefined) {
    at = `line ${where.line}${where.column !== undefined ? `, column ${where.column}` : ""}`;
  }
  if (where.path !== undefined)
    at += `${at === "" ? "" : " "}${where.path}`;
  return at === "" ? "" : `${at}: `;
}
var LOCATE_MAX_LINES = 2000;
function parseYaml(text, options = {}) {
  const source = normalize(text);
  const rules = strictRules(options.strict);
  let value;
  try {
    value = Bun.YAML.parse(source);
  } catch (error) {
    const reason = errorReason(error);
    const at = locateSyntaxError(source);
    throw new ConfigError2("CONFIG_INVALID", reason, { file: options.file, ...at }, { cause: error });
  }
  if (rules !== undefined) {
    const hit = scanStrict(source, rules);
    if (hit !== undefined) {
      throw new ConfigError2("CONFIG_INVALID", hit.message, { file: options.file, ...hit.at });
    }
  }
  return value;
}
function normalize(text) {
  return (text.charCodeAt(0) === 65279 ? text.slice(1) : text).replace(/\r\n?/g, `
`);
}
function errorReason(error) {
  const message = error instanceof Error ? error.message : String(error);
  return message.replace(/^YAML Parse error:\s*/, "").replace(/\s+/g, " ").trim() || "invalid YAML";
}
function parses(text) {
  try {
    Bun.YAML.parse(text);
    return true;
  } catch {
    return false;
  }
}
function locateSyntaxError(text) {
  const lines = text.split(`
`);
  if (lines[lines.length - 1] === "")
    lines.pop();
  if (lines.length === 0 || lines.length > LOCATE_MAX_LINES)
    return {};
  let good = lines.length - 1;
  while (good > 0 && !parses(lines.slice(0, good).join(`
`)))
    good--;
  const head = good === 0 ? "" : `${lines.slice(0, good).join(`
`)}
`;
  const failing = lines[good];
  let column = failing.length;
  while (column > 0 && !parses(head + failing.slice(0, column)))
    column--;
  return { line: good + 1, column: column + 1 };
}
function strictRules(strict) {
  if (strict === undefined || strict === false)
    return;
  const all = { duplicateKeys: true, anchors: true, tags: true, multiDocument: true, complexKeys: true };
  if (strict === true)
    return all;
  return {
    duplicateKeys: strict.duplicateKeys === true,
    anchors: strict.anchors === true,
    tags: strict.tags === true,
    multiDocument: strict.multiDocument === true,
    complexKeys: strict.complexKeys === true
  };
}

class Stop {
  hit;
  constructor(hit) {
    this.hit = hit;
  }
}
function scanStrict(text, rules) {
  try {
    new StrictScanner(text, rules).run();
  } catch (stop) {
    if (stop instanceof Stop)
      return stop.hit;
    throw stop;
  }
  return;
}

class StrictScanner {
  text;
  rules;
  starts = [0];
  constructor(text, rules) {
    this.text = text;
    this.rules = rules;
    for (let i = 0;i < text.length; i++)
      if (text[i] === `
`)
        this.starts.push(i + 1);
  }
  at(offset) {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = lo + hi + 1 >> 1;
      if (this.starts[mid] <= offset)
        lo = mid;
      else
        hi = mid - 1;
    }
    return { line: lo + 1, column: offset - this.starts[lo] + 1 };
  }
  report(rule, offset, message) {
    if (this.rules[rule])
      throw new Stop({ message, at: this.at(offset) });
  }
  lineOf(offset) {
    return this.at(offset).line - 1;
  }
  lineEnd(i) {
    return i + 1 < this.starts.length ? this.starts[i + 1] - 1 : this.text.length;
  }
  token(offset) {
    const c = this.text[offset];
    if (c === "&")
      this.report("anchors", offset, "anchors are not allowed (strict)");
    else if (c === "*")
      this.report("anchors", offset, "aliases are not allowed (strict)");
    else if (c === "!")
      this.report("tags", offset, "tags are not allowed (strict)");
  }
  run() {
    const { text } = this;
    const scopes = [];
    let skipAbove;
    let sawContent = false;
    let sawStart = false;
    let ended = false;
    let i = 0;
    while (i < this.starts.length) {
      const ls = this.starts[i];
      const le = this.lineEnd(i);
      const line = text.slice(ls, le);
      const indent = /^ */.exec(line)[0].length;
      const content = line.slice(indent);
      if (skipAbove !== undefined) {
        if (content.trim() === "" || indent > skipAbove) {
          i++;
          continue;
        }
        skipAbove = undefined;
      }
      if (content.trim() === "" || content.startsWith("#")) {
        i++;
        continue;
      }
      if (indent === 0 && !sawContent && !sawStart && line.startsWith("%")) {
        i++;
        continue;
      }
      if (indent === 0 && /^(---|\.\.\.)(?=\s|$)/.test(line)) {
        if (line.startsWith("---")) {
          if (sawContent || sawStart || ended)
            this.report("multiDocument", ls, "more than one document (strict)");
          sawStart = true;
          const tail = line.slice(3);
          const first = tail.search(/\S/);
          if (first >= 0 && tail[first] !== "#") {
            sawContent = true;
            this.token(ls + 3 + first);
          }
        } else {
          ended = true;
        }
        scopes.length = 0;
        i++;
        continue;
      }
      if (ended)
        this.report("multiDocument", ls + indent, "content after the end of the document (strict)");
      sawContent = true;
      while (scopes.length > 0 && scopes[scopes.length - 1].col > indent)
        scopes.pop();
      let col = indent;
      let parent = indent;
      for (;; ) {
        const rest = line.slice(col);
        if (rest !== "-" && !rest.startsWith("- "))
          break;
        parent = col;
        col += 1;
        while (line[col] === " ")
          col++;
        if (col >= line.length)
          break;
      }
      const rest = line.slice(col);
      if (rest === "" || rest.startsWith("#")) {
        i++;
        continue;
      }
      const base = ls + col;
      this.token(base);
      if (rest === "?" || rest.startsWith("? ")) {
        this.report("complexKeys", base, "explicit keys (`? `) are not allowed (strict)");
        i++;
        continue;
      }
      let valueOffset = base;
      let valueParent = parent;
      const key = this.blockKey(rest);
      if (key !== undefined) {
        let scope = scopes[scopes.length - 1];
        if (scope === undefined || scope.col < col) {
          scope = { col, keys: new Set };
          scopes.push(scope);
        }
        if (scope.keys.has(key.name))
          this.report("duplicateKeys", base, `duplicate key "${key.name}" (strict)`);
        scope.keys.add(key.name);
        valueOffset = base + key.valueFrom;
        valueParent = col;
      }
      const afterKey = key === undefined ? rest : rest.slice(key.valueFrom);
      const lead = afterKey.search(/\S/);
      if (lead < 0 || afterKey[lead] === "#") {
        i++;
        continue;
      }
      valueOffset += lead;
      this.token(valueOffset);
      while (text[valueOffset] === "&" || text[valueOffset] === "!") {
        while (valueOffset < le && !/\s/.test(text[valueOffset]))
          valueOffset++;
        while (text[valueOffset] === " " || text[valueOffset] === "\t")
          valueOffset++;
      }
      if (valueOffset >= le || text[valueOffset] === "#") {
        i++;
        continue;
      }
      const first = text[valueOffset];
      if (first === "|" || first === ">") {
        skipAbove = valueParent;
        i++;
      } else if (first === '"' || first === "'") {
        const end = this.quoted(valueOffset);
        i = Math.max(i, this.lineOf(Math.max(end - 1, 0))) + 1;
      } else if (first === "[" || first === "{") {
        const end = this.flow(valueOffset);
        i = Math.max(i, this.lineOf(Math.max(end - 1, 0))) + 1;
      } else {
        skipAbove = valueParent;
        i++;
      }
    }
  }
  blockKey(rest) {
    const q = rest[0];
    if (q === '"' || q === "'") {
      let j = 1;
      while (j < rest.length) {
        if (q === '"' && rest[j] === "\\")
          j += 2;
        else if (q === "'" && rest[j] === "'" && rest[j + 1] === "'")
          j += 2;
        else if (rest[j] === q)
          break;
        else
          j++;
      }
      if (j >= rest.length)
        return;
      let k = j + 1;
      while (rest[k] === " " || rest[k] === "\t")
        k++;
      if (rest[k] !== ":" || k + 1 < rest.length && !/\s/.test(rest[k + 1]))
        return;
      return { name: unquote(rest.slice(0, j + 1)), valueFrom: k + 1 };
    }
    if (q === "[" || q === "{")
      return;
    const colon = rest.search(/:(?:\s|$)/);
    if (colon < 0)
      return;
    const comment = rest.search(/(?:^|\s)#/);
    if (comment >= 0 && comment < colon)
      return;
    return { name: rest.slice(0, colon).trim(), valueFrom: colon + 1 };
  }
  quoted(offset) {
    const { text } = this;
    const q = text[offset];
    let j = offset + 1;
    while (j < text.length) {
      if (q === '"' && text[j] === "\\")
        j += 2;
      else if (q === "'" && text[j] === "'" && text[j + 1] === "'")
        j += 2;
      else if (text[j] === q)
        return j + 1;
      else
        j++;
    }
    return text.length;
  }
  flow(offset) {
    const { text } = this;
    const stack = [];
    let o = offset;
    while (o < text.length) {
      const c = text[o];
      const top = stack[stack.length - 1];
      if (c === " " || c === "\t" || c === `
`) {
        o++;
      } else if (c === "#" && (o === 0 || /\s/.test(text[o - 1]))) {
        while (o < text.length && text[o] !== `
`)
          o++;
      } else if (c === "[" || c === "{") {
        stack.push({ kind: c, keys: new Set, key: true });
        o++;
      } else if (c === "]" || c === "}") {
        stack.pop();
        o++;
        if (stack.length === 0)
          return o;
      } else if (c === ",") {
        if (top !== undefined)
          top.key = true;
        o++;
      } else if (c === ":") {
        if (top !== undefined)
          top.key = false;
        o++;
      } else if (c === "&" || c === "*" || c === "!") {
        this.token(o);
        while (o < text.length && !/[\s,[\]{}]/.test(text[o]))
          o++;
      } else {
        const start = o;
        let name;
        if (c === '"' || c === "'") {
          o = this.quoted(o);
          name = unquote(text.slice(start, o));
        } else {
          while (o < text.length) {
            const d = text[o];
            if (d === "," || d === "[" || d === "]" || d === "{" || d === "}")
              break;
            if (d === ":" && (o + 1 >= text.length || /[\s,[\]{}]/.test(text[o + 1])))
              break;
            if (d === "#" && /\s/.test(text[o - 1] ?? " "))
              break;
            o++;
          }
          name = text.slice(start, o).trim().replace(/\s+/g, " ");
        }
        if (top !== undefined && top.kind === "{" && top.key) {
          if (top.keys.has(name))
            this.report("duplicateKeys", start, `duplicate key "${name}" (strict)`);
          top.keys.add(name);
        }
      }
    }
    return text.length;
  }
}
function unquote(raw) {
  if (raw.startsWith("'"))
    return raw.slice(1, -1).replace(/''/g, "'");
  try {
    const value = JSON.parse(raw);
    if (typeof value === "string")
      return value;
  } catch {}
  return raw.slice(1, -1);
}
// src/spec.ts
class SpecError extends Error {
  name = "SpecError";
}
var FORGES = {
  "github.com": "GitHub",
  "gitlab.com": "GitLab",
  "codeberg.org": "Codeberg",
  "hf.co": "Hugging Face",
  "huggingface.co": "Hugging Face"
};
var isForge = (host) => Object.hasOwn(FORGES, host);
var DEFAULT_REPO = "skills";
var FALLBACK_NAME = "source";
function normalizeName(raw) {
  return raw.toLowerCase().replace(/\.git$/, "").replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");
}
var WIN32 = process.platform === "win32";
function basename2(path) {
  const parts = path.split(WIN32 ? /[\\/]/ : "/").filter(Boolean);
  return parts.length ? parts[parts.length - 1] : path;
}
function isLocal(spec) {
  if (spec.startsWith("/") || spec.startsWith("./") || spec.startsWith("../") || spec.startsWith("~"))
    return true;
  return WIN32 && (/^[A-Za-z]:[\\/]/.test(spec) || spec.startsWith("\\\\") || /^\.\.?\\/.test(spec));
}
var SCHEME = /^[a-z][a-z0-9+.-]*:(?=\/\/)/i;
function hasScheme(spec) {
  return SCHEME.test(spec);
}
function lowerScheme(spec) {
  return spec.replace(SCHEME, (scheme) => scheme.toLowerCase());
}
var TRANSPORT = /^[A-Za-z][A-Za-z0-9+.-]*::/;
function helperAddress(spec) {
  const m = TRANSPORT.exec(spec);
  return m && spec.length > m[0].length ? spec.slice(m[0].length) : undefined;
}
var FORMS = "expected a local path (/path, ./path, ../path, ~/path), scheme://..., transport::address, user@host:path, " + "github:owner[/repo], owner[/repo] or host.tld[/path]";
var GITHUB_OWNER = /^[A-Za-z0-9-]+$/;
var GITHUB_REPO = /^[A-Za-z0-9._-]+$/;
var NOT_IN_SEGMENT = /[\s\p{Cc}:@]/u;
function filled(seg) {
  return seg.trim() !== "";
}
function checkGithub(spec, owner, repo) {
  if (!GITHUB_OWNER.test(owner)) {
    throw new SpecError(`cannot resolve "${spec}": GitHub owner "${owner}" may only contain ASCII letters, digits and "-"; ${FORMS}`);
  }
  if (repo !== undefined && !GITHUB_REPO.test(repo)) {
    throw new SpecError(`cannot resolve "${spec}": GitHub repo "${repo}" may only contain ASCII letters, digits, ".", "_" and "-"; ${FORMS}`);
  }
}
function forgeLink(spec, written, rest, explicit) {
  const host = written.toLowerCase();
  const forge = FORGES[host];
  const segs = rest.split(/[?#]/, 1)[0].split("/").filter(Boolean);
  const hf = forge === "Hugging Face" && (segs[0] === "datasets" || segs[0] === "spaces");
  const prefix = hf ? [segs.shift()] : [];
  const owner = segs[0];
  if (!owner?.trim()) {
    if (explicit !== undefined)
      return { kind: "git", value: explicit, derivedName: nameFromUrl(explicit, "git") };
    throw new SpecError(`cannot resolve "${spec}": expected ${written}/${prefix.map((p) => `${p}/`).join("")}owner[/repo]`);
  }
  const tail = segs.slice(1).filter(filled);
  let repoPath;
  let view;
  if (host === "gitlab.com") {
    const dash = tail.indexOf("-");
    repoPath = dash === -1 ? tail : tail.slice(0, dash);
    view = dash === -1 ? [] : tail.slice(dash + 1);
  } else {
    repoPath = tail.slice(0, 1);
    view = tail.slice(1);
  }
  const repo = repoPath[repoPath.length - 1];
  if (explicit !== undefined && view.length === 0) {
    return { kind: "git", value: explicit, derivedName: nameFromUrl(explicit, "git") };
  }
  if (host === "github.com")
    checkGithub(spec, owner, repo);
  else
    for (const seg of repoPath.length ? repoPath : [DEFAULT_REPO])
      checkForge(spec, written, owner, seg);
  const value = `https://${host}/${[...prefix, owner, ...repoPath.length ? repoPath : [DEFAULT_REPO]].join("/")}`;
  const resolved = { kind: "git", value, derivedName: repoName(owner, repo) };
  if (view.length === 0)
    return resolved;
  const fail = (why) => {
    throw new SpecError(`cannot resolve "${spec}": ${why}`);
  };
  const page = () => fail(`a ${forge} ${JSON.stringify(view.join("/"))} page is not a source; add ${value}`);
  const decode = (seg) => {
    try {
      return decodeURIComponent(seg);
    } catch {
      return fail(`${JSON.stringify(seg)} in the link is not a valid %-escape`);
    }
  };
  const tree = (at) => {
    if (view[at] === undefined)
      fail(`a ${forge} tree link without a ref; add ${value}`);
    const link = { ...resolved, ref: decode(view[at]) };
    const sub = view.slice(at + 1).map(decode);
    if (sub.length > 0)
      link.path = sub.join("/");
    return link;
  };
  const pin = (at, what) => {
    if (view[at] === undefined)
      fail(`a ${forge} ${what} link without a ${what === "release" ? "tag" : "commit"}; add ${value}`);
    if (view.length > at + 1)
      page();
    return { ...resolved, ref: decode(view[at]) };
  };
  const file = (at, treeOf) => {
    const ref = view[at];
    const pinned = ref === undefined ? "" : `, or ${treeOf(ref)} to pin ref "${ref}"`;
    return fail(`a ${forge} file link; a source is a repository, not a file: add ${value}${pinned}`);
  };
  const [v0, v1] = view;
  switch (forge) {
    case "GitHub":
    case "Hugging Face":
      if (v0 === "tree")
        return tree(1);
      if (v0 === "blob" || forge === "Hugging Face" && (v0 === "resolve" || v0 === "raw"))
        return file(1, (r) => `${value}/tree/${r}`);
      if (v0 === "commit")
        return pin(1, "commit");
      if (forge === "GitHub" && v0 === "releases" && v1 === "tag")
        return pin(2, "release");
      return page();
    case "GitLab":
      if (v0 === "tree")
        return tree(1);
      if (v0 === "blob" || v0 === "raw")
        return file(1, (r) => `${value}/-/tree/${r}`);
      if (v0 === "commit")
        return pin(1, "commit");
      if (v0 === "tags" || v0 === "releases")
        return pin(1, "release");
      return page();
    default: {
      const kinds = ["branch", "tag", "commit"];
      if (v0 === "src" && v1 !== undefined && kinds.includes(v1))
        return tree(2);
      if (v0 === "src" && v1 === undefined)
        return fail(`a ${forge} tree link without a ref; add ${value}`);
      if ((v0 === "raw" || v0 === "media") && v1 !== undefined && kinds.includes(v1))
        return file(2, (r) => `${value}/src/${v1}/${r}`);
      if (v0 === "commit")
        return pin(1, "commit");
      if (v0 === "releases" && v1 === "tag")
        return pin(2, "release");
      return page();
    }
  }
}
function checkForge(spec, forge, owner, repo) {
  for (const [what, seg] of [["owner", owner], ["repo", repo]]) {
    if (NOT_IN_SEGMENT.test(seg)) {
      throw new SpecError(`cannot resolve "${spec}": ${forge} ${what} "${seg}" must not contain whitespace, control characters, ":" or "@"; ${FORMS}`);
    }
  }
}
function isScpLike(spec) {
  return /^[^@/]+@[^:/]+:/.test(spec);
}
function isTarball(url) {
  return /\.(?:tar\.gz|tgz)$/i.test(url);
}
function repoName(owner, repo) {
  const name = repo === undefined ? "" : normalizeName(repo);
  return name && name !== DEFAULT_REPO ? name : normalizeName(owner);
}
function nameFromPath(path) {
  const segs = path.split("/").filter(Boolean);
  if (segs.length === 0)
    return normalizeName(path);
  return repoName(segs[0], segs.length > 1 ? segs[segs.length - 1] : undefined);
}
function nameFromUrl(spec, kind) {
  if (isScpLike(spec)) {
    const path = spec.slice(spec.indexOf(":") + 1);
    if (kind === "git")
      return nameFromPath(path);
    return normalizeName(basename2(path.split("/")[0] ?? path));
  }
  try {
    const u = new URL(spec);
    const segs = u.pathname.split("/").filter(Boolean);
    if (kind === "git" && segs.length > 0)
      return nameFromPath(u.pathname);
    return normalizeName(u.hostname);
  } catch {
    return normalizeName(spec);
  }
}
function nameFromHelper(address) {
  return hasScheme(address) || isScpLike(address) ? nameFromUrl(address, "git") : nameFromPath(address);
}
function resolveSpec(spec, probe) {
  const r = resolveAddress(spec, probe);
  return isSourceName(r.derivedName) ? r : { ...r, derivedName: FALLBACK_NAME };
}
var PROBE_NEEDED = Symbol("probe needed");
async function resolveSpecProbing(spec, probe) {
  let asked;
  try {
    return resolveSpec(spec, (baseUrl) => {
      asked = baseUrl;
      throw PROBE_NEEDED;
    });
  } catch (err) {
    if (err !== PROBE_NEEDED)
      throw err;
  }
  const result = await probe(asked);
  return resolveSpec(spec, () => result);
}
function resolveAddress(spec, probe) {
  const s = spec.trim();
  if (!s)
    throw new SpecError(`cannot resolve "${spec}": empty source; ${FORMS}`);
  if (s.startsWith("-"))
    throw new SpecError(`cannot resolve "${spec}": a source must not start with "-"`);
  if (isLocal(s)) {
    return { kind: "local", value: s, derivedName: normalizeName(basename2(s)) };
  }
  const address = helperAddress(s);
  if (address !== undefined)
    return { kind: "git", value: s, derivedName: nameFromHelper(address) };
  if (hasScheme(s) || isScpLike(s)) {
    const value = lowerScheme(s);
    const kind = isTarball(value) ? "url" : "git";
    const forge = /^https:\/\/([^/?#]+)\//.exec(value);
    if (kind === "git" && forge && isForge(forge[1].toLowerCase())) {
      return forgeLink(spec, forge[1], value.slice(forge[0].length), value.split(/[?#]/, 1)[0]);
    }
    return { kind, value, derivedName: nameFromUrl(value, kind) };
  }
  if (/^github:/i.test(s)) {
    const path = s.slice("github:".length);
    if (!path.split(/[/?#]/, 1)[0].trim())
      throw new SpecError(`cannot resolve "${spec}": expected github:owner[/repo]`);
    return forgeLink(spec, "github.com", path);
  }
  const slash = s.indexOf("/");
  const firstSeg = slash === -1 ? s : s.slice(0, slash);
  const rest = slash === -1 ? "" : s.slice(slash + 1);
  if (isForge(firstSeg.toLowerCase()) && slash !== -1)
    return forgeLink(spec, firstSeg, rest);
  const colon = firstSeg.indexOf(":");
  if (colon !== -1 && !firstSeg.includes(".")) {
    throw new SpecError(`cannot resolve "${spec}": unknown prefix "${firstSeg.slice(0, colon + 1)}"; ${FORMS}`);
  }
  const hostPort = firstSeg.slice(firstSeg.lastIndexOf("@") + 1);
  const portAt = hostPort.indexOf(":");
  if (portAt !== -1 && !/^\d+$/.test(hostPort.slice(portAt + 1))) {
    throw new SpecError(`cannot resolve "${spec}": port "${hostPort.slice(portAt + 1)}" of ${hostPort.slice(0, portAt)} is not a number; ${FORMS}`);
  }
  if (slash === -1) {
    if (!firstSeg.includes(".")) {
      checkGithub(spec, firstSeg, undefined);
      return {
        kind: "git",
        value: `https://github.com/${firstSeg}/${DEFAULT_REPO}`,
        derivedName: normalizeName(firstSeg)
      };
    }
    return probeGeneric(`https://${firstSeg}/${DEFAULT_REPO}`, firstSeg, spec, probe);
  }
  if (!firstSeg.includes("."))
    return forgeLink(spec, "github.com", s);
  const path = rest.replace(/\/+$/, "");
  const base = path ? `https://${firstSeg}/${path}` : `https://${firstSeg}/${DEFAULT_REPO}`;
  return probeGeneric(base, firstSeg, spec, probe);
}
function probeGeneric(baseUrl, host, original, probe) {
  const result = probe(baseUrl);
  if (result.git) {
    return { kind: "git", value: baseUrl, derivedName: normalizeName(host) };
  }
  if (result.tarball) {
    return { kind: "url", value: `${baseUrl}.tar.gz`, derivedName: normalizeName(host) };
  }
  throw new SpecError(`cannot resolve "${original}": neither ${baseUrl} (git) nor ${baseUrl}.tar.gz (tarball) responded`);
}

// src/bundles.ts
class BundleError extends Error {
  name = "BundleError";
}
var PATTERN_CHAR = "*";
function isPattern(name) {
  return name.includes(PATTERN_CHAR);
}
function matchesPattern(pattern, name) {
  const re = pattern.split(PATTERN_CHAR).map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp(`^${re}$`).test(name);
}
function sameIdentity(a, b) {
  return normalizeIdentity(a) === normalizeIdentity(b);
}
function normalizeIdentity(u) {
  let s = u.trim().replace(/\/+$/, "").replace(/\.git$/, "");
  const m = /^([a-z][a-z0-9+.-]*:\/\/)([^/]*)(.*)$/i.exec(s);
  if (m)
    s = m[1].toLowerCase() + m[2].toLowerCase() + m[3];
  return s;
}
function matchEntry(cat, type, entry) {
  return isPattern(entry) ? cat.items.filter((i) => i.type === type && matchesPattern(entry, i.name)) : cat.items.filter((i) => i.type === type && i.name === entry);
}
var TYPE_KEYS = { skills: "skill", agents: "agent", rules: "rule" };
var KEYS = new Set(["description", "skills", "agents", "rules", "bundles", "vars"]);
var noProbe = () => {
  throw new SpecError("probe");
};
function plain(v) {
  if (Array.isArray(v))
    return v.map(plain);
  if (v !== null && typeof v === "object") {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)]));
  }
  return v;
}
function stringList(value, key) {
  if (value === undefined || value === null)
    return [];
  if (!Array.isArray(value))
    throw new BundleError(`${key} must be a list`);
  return value.map((v) => {
    if (typeof v !== "string")
      throw new BundleError(`${key} entries must be strings (got ${JSON.stringify(plain(v))})`);
    if (v.trim() === "")
      throw new BundleError(`${key} has an empty entry`);
    return v.trim();
  });
}
function foreignEntry(type, entry, key) {
  const at = entry.indexOf("@");
  const name = entry.slice(0, at);
  const spec = entry.slice(at + 1);
  if (name === "" || spec === "")
    throw new BundleError(`${key}: "${entry}" has an empty name or address`);
  let url;
  let kind;
  let derivedName;
  try {
    const r = resolveSpec(spec, noProbe);
    if (r.kind === "local") {
      throw new BundleError(`${key}: "${entry}" names a local path; a bundle can only name remote sources`);
    }
    if (r.ref !== undefined) {
      const pins = `ref ${JSON.stringify(r.ref)}${r.path === undefined ? "" : ` and path ${JSON.stringify(r.path)}`}`;
      throw new BundleError(`${key}: "${entry}" pins ${pins}, but an entry names its source by address alone: write ${name}@${r.value}`);
    }
    url = r.value;
    kind = r.kind;
    derivedName = r.derivedName;
  } catch (err) {
    if (err instanceof BundleError)
      throw err;
    if (err instanceof SpecError && err.message === "probe") {
      throw new BundleError(`${key}: "${entry}": a generic host must be written as a full https:// URL`);
    }
    throw new BundleError(`${key}: "${entry}": ${err.message}`);
  }
  try {
    sourceFields(kind === "git" ? { git: url } : { url }, `sources.${derivedName}`);
  } catch (err) {
    if (err instanceof ConfigError)
      throw new BundleError(`${key}: "${entry}" cannot be added as a source: ${err.message}`);
    throw err;
  }
  return { type, entry, name, spec, url, kind, derivedName };
}
function parseBundle(text) {
  let parsed;
  try {
    parsed = parseYaml(text, { strict: true });
  } catch (err) {
    if (err instanceof ConfigError2)
      throw new BundleError(err.message);
    throw err;
  }
  if (parsed === null || parsed === undefined)
    parsed = {};
  if (typeof parsed !== "object" || Array.isArray(parsed))
    throw new BundleError("a bundle file must be a mapping");
  const data = parsed;
  for (const key of Object.keys(data)) {
    if (!KEYS.has(key))
      throw new BundleError(`unknown key "${key}" (allowed: ${[...KEYS].join(", ")})`);
  }
  if (typeof data.description !== "string" || data.description.trim() === "") {
    throw new BundleError("description is required (a string)");
  }
  const def = { description: data.description, items: [], foreign: [], bundles: [], vars: {} };
  for (const [key, type] of Object.entries(TYPE_KEYS)) {
    for (const entry of stringList(data[key], key)) {
      if (entry.includes("@"))
        def.foreign.push(foreignEntry(type, entry, key));
      else
        def.items.push({ type, entry });
    }
  }
  for (const name of stringList(data.bundles, "bundles")) {
    if (name.includes("@"))
      throw new BundleError(`bundles: "${name}" must be a bare name of this source`);
    if (isPattern(name))
      throw new BundleError(`bundles: "${name}": patterns over bundle names are not supported`);
    def.bundles.push(name);
  }
  const vars = data.vars;
  if (vars !== undefined && vars !== null) {
    if (typeof vars !== "object" || Array.isArray(vars)) {
      throw new BundleError("vars must be a mapping");
    }
    def.vars = plain(vars);
  }
  return def;
}
function entryMiss(type, entry, count) {
  if (count > 0 || entry === PATTERN_CHAR)
    return;
  return isPattern(entry) ? `pattern ${type}:${entry} matches nothing` : `${type} ${entry} not found in the source`;
}
function expandBundle(cat, name) {
  const byName = new Map(cat.bundles.map((b) => [b.name, b]));
  const members = new Map;
  const out = { items: [], foreign: [], warnings: [] };
  const visit = (bundle, path, outer) => {
    const cb = byName.get(bundle);
    if (!cb) {
      throw new BundleError(path.length === 0 ? `bundle ${bundle} not found` : `bundle ${bundle} (included by ${path.at(-1)}) not found`);
    }
    if (cb.error !== undefined) {
      throw new BundleError(path.length === 0 ? `bundle ${bundle}: ${cb.error}` : `bundle ${bundle} (included by ${path.at(-1)}): ${cb.error}`);
    }
    const here = [...path, bundle];
    const chain = { path: here, vars: { ...cb.def.vars }, setters: {} };
    for (const k of Object.keys(cb.def.vars))
      chain.setters[k] = bundle;
    if (outer) {
      Object.assign(chain.vars, outer.vars);
      Object.assign(chain.setters, outer.setters);
    }
    for (const { type, entry } of cb.def.items) {
      const found = matchEntry(cat, type, entry);
      const miss = entryMiss(type, entry, found.length);
      if (miss)
        out.warnings.push({ bundle, message: miss });
      for (const ci of found) {
        const key = `${ci.type}/${ci.name}`;
        const m = members.get(key) ?? { type: ci.type, name: ci.name, chains: [] };
        if (!m.chains.some((c) => c.path.join("/") === here.join("/")))
          m.chains.push(chain);
        members.set(key, m);
      }
    }
    for (const f of cb.def.foreign)
      out.foreign.push({ ...f, chain });
    for (const inner of cb.def.bundles) {
      if (here.includes(inner))
        throw new BundleError(`bundle cycle ${[...here.slice(here.indexOf(inner)), inner].join(" \u2192 ")}`);
      visit(inner, here, { ...chain, path: here });
    }
  };
  visit(name, [], undefined);
  out.items = [...members.values()];
  return out;
}

// src/targets.ts
import { existsSync as existsSync3, lstatSync as lstatSync2, readdirSync, readFileSync as readFileSync3 } from "fs";
import { join as join4, win32 } from "path";

// src/gitignore.ts
import { execFileSync } from "child_process";
import { existsSync as existsSync2, readFileSync as readFileSync2, rmSync as rmSync2 } from "fs";
import { join as join3, posix } from "path";

// src/gitenv.ts
var REPO_LOCAL_VARS = [
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_CONFIG",
  "GIT_OBJECT_DIRECTORY",
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_IMPLICIT_WORK_TREE",
  "GIT_GRAFT_FILE",
  "GIT_INDEX_FILE",
  "GIT_NO_REPLACE_OBJECTS",
  "GIT_REPLACE_REF_BASE",
  "GIT_PREFIX",
  "GIT_SHALLOW_FILE",
  "GIT_COMMON_DIR"
];
function gitEnv(extra = {}) {
  const env = { ...process.env };
  for (const name of REPO_LOCAL_VARS)
    delete env[name];
  return { ...env, GIT_TERMINAL_PROMPT: "0", ...extra };
}

// src/gitignore.ts
var BEGIN = "# >>> skilletor >>>";
var END = "# <<< skilletor <<<";
var SKILL_GITIGNORE = `# installed by skilletor, not committed ("gitignore": false in skilletor.json to commit)
*
`;
var PROJECT_CLAUDE_ENTRIES = ["skilletor.lock.json", "skilletor.local.json", "agents/**/.local.*", "rules/**/.local.*"];
var LOCAL_ENTRIES = ["agents/**/.local.*", "rules/**/.local.*"];
var CODEX_ENTRIES = ["agents/**/.local.*", "skilletor-rules.md"];
function updateGitignore(opts) {
  return updateBlockFile(join3(opts.dir, ".gitignore"), opts);
}
var WORKTREE_INCLUDE = ".worktreeinclude";
function updateWorktreeInclude(opts) {
  return updateBlockFile(join3(opts.dir, WORKTREE_INCLUDE), opts);
}
function textLines(text) {
  const lines = [];
  let start = 0;
  while (start < text.length) {
    const newline = text.indexOf(`
`, start);
    if (newline === -1) {
      lines.push({ text: text.slice(start), start, end: text.length, eol: "" });
      break;
    }
    const contentEnd = newline > start && text[newline - 1] === "\r" ? newline - 1 : newline;
    lines.push({ text: text.slice(start, contentEnd), start, end: newline + 1, eol: text.slice(contentEnd, newline + 1) });
    start = newline + 1;
  }
  return lines;
}
function blockEntries(path) {
  try {
    const lines = textLines(readFileSync2(path, "utf8"));
    const { begin, end, hasBlock } = blockOf(lines);
    return hasBlock ? lines.slice(begin + 1, end).map((line) => line.text) : [];
  } catch {
    return [];
  }
}
function updateBlockFile(path, opts) {
  const existed = existsSync2(path);
  const existing = existed ? readFileSync2(path, "utf8") : "";
  const lines = textLines(existing);
  const block = blockOf(lines);
  const entries = [...new Set(opts.entries)].sort();
  const write = opts.enabled && entries.length > 0;
  let result = existing;
  let change;
  if (block.hasBlock) {
    const current = lines.slice(block.begin + 1, block.end).map((line) => line.text);
    if (write && current.length === entries.length && current.every((entry, i) => entry === entries[i])) {
      return "unchanged";
    }
    const first = lines[block.begin];
    const last = lines[block.end];
    if (write) {
      const newline = first.eol || last.eol || lines.find((line) => line.eol)?.eol || `
`;
      const replacement = [BEGIN, ...entries, END].join(newline) + last.eol;
      result = existing.slice(0, first.start) + replacement + existing.slice(last.end);
      change = "changed";
    } else {
      const before = existing.slice(0, first.start);
      const after = existing.slice(last.end);
      result = before + after;
      change = "removed";
    }
  } else if (write) {
    const newline = lines.find((line) => line.eol)?.eol || `
`;
    let separator = "";
    if (existing.length > 0) {
      separator = existing.endsWith(newline + newline) ? "" : existing.endsWith(newline) ? newline : newline + newline;
    }
    result = existing + separator + [BEGIN, ...entries, END].join(newline) + newline;
    change = "created";
  } else {
    return "unchanged";
  }
  if (result === "") {
    if (existed)
      rmSync2(path, { force: true });
    return change;
  }
  if (result !== existing)
    atomicWrite(path, result);
  return change;
}
function blockOf(lines) {
  const begin = lines.findIndex((line) => line.text === BEGIN);
  const end = lines.findIndex((line) => line.text === END);
  return { begin, end, hasBlock: begin !== -1 && end !== -1 && end > begin };
}
function hasBlock(dir) {
  try {
    return blockOf(textLines(readFileSync2(join3(dir, ".gitignore"), "utf8"))).hasBlock;
  } catch {
    return false;
  }
}
function skillGitignorePath(name) {
  return posix.join("skills", name, ".gitignore");
}
function withSkillGitignore(output, name) {
  const out = new Map(output);
  out.set(skillGitignorePath(name), Buffer.from(SKILL_GITIGNORE, "utf8"));
  return out;
}
var LS_FILES_BATCH = 500;
function gitTracked(dir, paths) {
  const out = [];
  for (let i = 0;i < paths.length; i += LS_FILES_BATCH) {
    try {
      const listed = execFileSync("git", ["-C", dir, "--literal-pathspecs", "ls-files", "-z", "--", ...paths.slice(i, i + LS_FILES_BATCH)], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 5000, windowsHide: true, env: gitEnv() });
      out.push(...listed.split("\x00").filter(Boolean));
    } catch {
      return [];
    }
  }
  return out;
}
function isGitWorkTree(dir) {
  try {
    return execFileSync("git", ["-C", dir, "rev-parse", "--is-inside-work-tree"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5000,
      windowsHide: true,
      env: gitEnv()
    }).trim() === "true";
  } catch {
    return false;
  }
}

// src/targets.ts
class TargetError extends Error {
  name = "TargetError";
}
var under = (dir) => (r) => join4(r.base, dir);
var claudeDir = (r) => r.scope === "user" && r.claudeDir || join4(r.base, ".claude");
var codexHomeDir = (r) => r.codexHome || join4(r.base, ".codex");
var hermesHomeDir = (r) => r.hermesHome || defaultHermesHome(r.base);
var LAYOUTS = {
  claude: {
    harness: "claude",
    keyPrefix: "",
    roots: { skill: claudeDir, agent: claudeDir, rule: claudeDir },
    localTypes: ["agent", "rule"]
  },
  codex: {
    harness: "codex",
    keyPrefix: "codex:",
    roots: {
      skill: under(".agents"),
      agent: (r) => r.scope === "user" ? codexHomeDir(r) : join4(r.base, ".codex"),
      rule: (r) => r.scope === "user" ? codexHomeDir(r) : join4(r.base, ".codex")
    },
    blockTypes: ["rule"],
    localTypes: ["agent"]
  },
  hermes: {
    harness: "hermes",
    keyPrefix: "hermes:",
    roots: { skill: (r) => r.scope === "user" ? hermesHomeDir(r) : join4(r.base, ".hermes") },
    projectVia: { skill: "codex" },
    noGitignoreBlock: true
  }
};
var LOCAL_PREFIX = ".local.";
function placeOutput(harness, type, output) {
  if (!LAYOUTS[harness].localTypes?.includes(type))
    return { output, claims: [] };
  const placed = new Map;
  const claims = [];
  for (const [rel, buf] of output) {
    const cut = Math.max(rel.lastIndexOf("/"), rel.lastIndexOf("\\")) + 1;
    placed.set(rel.slice(0, cut) + LOCAL_PREFIX + rel.slice(cut), buf);
    claims.push(rel);
  }
  return { output: placed, claims };
}
function lacksLocalPrefix(harness, type, paths) {
  if (!LAYOUTS[harness].localTypes?.includes(type))
    return false;
  return paths.some((rel) => !rel.slice(Math.max(rel.lastIndexOf("/"), rel.lastIndexOf("\\")) + 1).startsWith(LOCAL_PREFIX));
}
var DETECTED = ["claude", "codex"];
function defaultHermesHome(home, platform = process.platform, env = process.env) {
  if (platform !== "win32")
    return join4(home, ".hermes");
  return win32.join(env.LOCALAPPDATA?.trim() || win32.join(home, "AppData", "Local"), "hermes");
}
function defaultMarkers(home, codexHome, claudeDir) {
  const cx = codexHome || join4(home, ".codex");
  return {
    claude: claudeDir ? [join4(claudeDir, ".claude.json"), join4(claudeDir, "settings.json"), join4(claudeDir, "projects")] : [join4(home, ".claude.json"), join4(home, ".claude", "settings.json"), join4(home, ".claude", "projects")],
    codex: ["config.toml", "auth.json", "sessions", "installation_id"].map((f) => join4(cx, f))
  };
}
function detectHarnesses(markers) {
  return DETECTED.filter((h) => (markers[h] ?? []).some((p) => existsSync3(p)));
}
function pathIsEvidence(path) {
  try {
    lstatSync2(path);
    return true;
  } catch {
    return false;
  }
}
function pathIsLink(path) {
  try {
    return lstatSync2(path).isSymbolicLink();
  } catch {
    return false;
  }
}
function rootHasEvidence(root, classify) {
  let rootStat;
  try {
    rootStat = lstatSync2(root);
  } catch {
    return false;
  }
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory())
    return true;
  const visit = (dir, prefix) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return false;
    }
    for (const entry of entries) {
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      const abs = join4(dir, entry.name);
      const verdict = classify(rel, abs, entry.isDirectory());
      if (verdict === "skip")
        continue;
      if (verdict === "evidence" || entry.isSymbolicLink() || !entry.isDirectory())
        return true;
      if (visit(abs, rel))
        return true;
    }
    return false;
  };
  return visit(root, "");
}
function ownedSkills(lock, harness) {
  const out = new Set;
  for (const key of Object.keys(lock)) {
    const parsed = parseLockKey(key);
    if (parsed.harness === harness && parsed.type === "skill")
      out.add(parsed.target);
  }
  return out;
}
function ownedFiles(lock, harness, types) {
  const out = new Set;
  for (const [key, entry] of Object.entries(lock)) {
    const parsed = parseLockKey(key);
    if (parsed.harness !== harness || !types.includes(parsed.type))
      continue;
    const files = entry !== null && typeof entry === "object" && entry.files !== null && typeof entry.files === "object" ? Object.keys(entry.files) : [];
    for (const file of files)
      out.add(file);
  }
  return out;
}
function inOwnedSkill(rel, owned) {
  for (const target of owned)
    if (rel === target || rel.startsWith(`${target}/`))
      return true;
  return false;
}
function generatedSkillDir(rel, abs, directory) {
  if (!directory || !/^skills\/[^/]+$/.test(rel))
    return false;
  try {
    return readFileSync3(join4(abs, ".gitignore"), "utf8") === SKILL_GITIGNORE;
  } catch {
    return false;
  }
}
function claudeSettingsAreEvidence(path, text) {
  let value;
  try {
    value = JSON.parse(text ?? readFileSync3(path, "utf8"));
  } catch {
    return true;
  }
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return true;
  const settings = value;
  if (Object.keys(settings).some((key) => key !== "enabledPlugins" && key !== "extraKnownMarketplaces"))
    return true;
  const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const enabled = settings.enabledPlugins;
  const marketplaces = settings.extraKnownMarketplaces;
  if (Object.hasOwn(settings, "enabledPlugins") && !object(enabled))
    return true;
  if (Object.hasOwn(settings, "extraKnownMarketplaces") && !object(marketplaces))
    return true;
  const enabledEntries = Object.entries(object(enabled) ? enabled : {});
  const marketplaceKeys = Object.keys(object(marketplaces) ? marketplaces : {});
  if (enabledEntries.length === 0)
    return marketplaceKeys.length > 0;
  if (enabledEntries.length !== 1)
    return true;
  const [key, pluginValue] = enabledEntries[0];
  const at = key.lastIndexOf("@");
  if (at <= 0 || at === key.length - 1 || key.slice(0, at) !== "skilletor" || pluginValue !== true)
    return true;
  const marketplace = key.slice(at + 1);
  return marketplaceKeys.some((name) => name !== marketplace);
}
function skillEvidenceVerdict(rel, abs, directory) {
  if (!/^skills\/[^/]+$/.test(rel))
    return;
  if (!directory)
    return pathIsLink(abs) ? "evidence" : "skip";
  return pathIsEvidence(join4(abs, "SKILL.md")) ? "evidence" : "skip";
}
function detectProjectHarnesses(projectDir, lock, settingsText) {
  const evidence = new Set;
  const claudeOwned = ownedSkills(lock, "claude");
  const claudeFiles = ownedFiles(lock, "claude", ["skill", "agent", "rule"]);
  const projectedSettings = settingsText === undefined ? undefined : !claudeFiles.has("settings.json") && claudeSettingsAreEvidence(join4(projectDir, ".claude", "settings.json"), settingsText);
  if (pathIsEvidence(join4(projectDir, "CLAUDE.md")) || projectedSettings || rootHasEvidence(join4(projectDir, ".claude"), (rel, abs, directory) => {
    if (["skilletor.json", "skilletor.local.json", "skilletor.lock.json", ".gitignore", "skilletor"].includes(rel))
      return "skip";
    if (claudeFiles.has(rel))
      return "skip";
    if (rel === "settings.json")
      return projectedSettings ?? claudeSettingsAreEvidence(abs) ? "evidence" : "skip";
    if (inOwnedSkill(rel, claudeOwned) || generatedSkillDir(rel, abs, directory))
      return "skip";
    const skill = skillEvidenceVerdict(rel, abs, directory);
    if (skill)
      return skill;
    const [top, ...rest] = rel.split("/");
    if ((top === "agents" || top === "rules") && rest.at(-1)?.startsWith(".local."))
      return "skip";
    return "inspect";
  }))
    evidence.add("claude");
  const codexOwned = ownedSkills(lock, "codex");
  const codexFiles = ownedFiles(lock, "codex", ["agent", "rule"]);
  const agents = rootHasEvidence(join4(projectDir, ".agents"), (rel, abs, directory) => {
    const top = rel.split("/")[0];
    if (rel === ".gitignore" || top !== "skills")
      return "skip";
    if (inOwnedSkill(rel, codexOwned) || generatedSkillDir(rel, abs, directory))
      return "skip";
    return skillEvidenceVerdict(rel, abs, directory) ?? "inspect";
  });
  const codex = rootHasEvidence(join4(projectDir, ".codex"), (rel) => {
    if (rel === ".gitignore" || rel === RULES_EVIDENCE_EXCLUSION || codexFiles.has(rel))
      return "skip";
    const parts = rel.split("/");
    if (parts[0] === "agents" && parts.at(-1)?.startsWith(".local."))
      return "skip";
    return "inspect";
  });
  if (agents || codex || pathIsEvidence(join4(projectDir, "AGENTS.override.md")))
    evidence.add("codex");
  const hermesOwned = ownedSkills(lock, "hermes");
  if (rootHasEvidence(join4(projectDir, ".hermes"), (rel, abs, directory) => {
    if (rel === ".gitignore")
      return "skip";
    if (inOwnedSkill(rel, hermesOwned) || generatedSkillDir(rel, abs, directory))
      return "skip";
    return skillEvidenceVerdict(rel, abs, directory) ?? "inspect";
  }))
    evidence.add("hermes");
  return HARNESSES.filter((h) => evidence.has(h));
}
var RULES_EVIDENCE_EXCLUSION = "skilletor-rules.md";
function selectTargets(configured, detected, markers) {
  const machine = configured.user ?? detected;
  if (machine.length === 0) {
    const looked = markers ? ` (looked for ${DETECTED.filter((h) => markers[h]).map((h) => `${h}: ${markers[h].join(", ")}`).join("; ")})` : "";
    throw new TargetError(`no agent harness detected${looked}; set "targets": ["claude"], "codex" and/or "hermes" in ~/.claude/skilletor.json`);
  }
  const warnings = [];
  let project = machine;
  let projectUnresolved;
  if (configured.project) {
    project = machine.filter((h) => configured.project.includes(h));
    if (project.length === 0) {
      warnings.push(`project targets (${configured.project.join(", ")}) are not in use on this machine ` + `(${machine.join(", ")}); nothing is installed for the project`);
    }
  } else if (configured.projectEvidence !== undefined) {
    if (configured.projectEvidence.length > 0) {
      project = machine.filter((h) => configured.projectEvidence.includes(h));
      if (project.length === 0) {
        warnings.push(`project harness evidence (${configured.projectEvidence.join(", ")}) is not in use on this machine ` + `(${machine.join(", ")}); nothing is installed for the project`);
      }
    } else if (machine.length === 1) {
      project = [...machine];
    } else {
      project = [...machine];
      projectUnresolved = true;
      warnings.push(`project targets are ambiguous: no project-local harness evidence for machine targets (${machine.join(", ")}); ` + `set "targets" in the project's .claude/skilletor.json or .claude/skilletor.local.json; ` + "project scope is left unchanged");
    }
  }
  return { user: [...machine], project, warnings, ...projectUnresolved ? { projectUnresolved } : {} };
}
var TYPE_OF_DIR = { skills: "skill", agents: "agent", rules: "rule" };
var PLUGIN_KEY_PREFIX = "plugin:";
function pluginKey(target) {
  return PLUGIN_KEY_PREFIX + target;
}
function isPluginKey(key) {
  return key.startsWith(PLUGIN_KEY_PREFIX);
}
function lockKey(harness, target) {
  return LAYOUTS[harness].keyPrefix + target;
}
function parseLockKey(key) {
  const colon = key.indexOf(":");
  const slash = key.indexOf("/");
  let harness = "claude";
  let target = key;
  if (colon !== -1 && (slash === -1 || colon < slash)) {
    const prefix = key.slice(0, colon + 1);
    harness = HARNESSES.find((h) => LAYOUTS[h].keyPrefix === prefix);
    target = key.slice(colon + 1);
  }
  const [dir, ...rest] = target.split("/");
  return { harness, target, type: TYPE_OF_DIR[dir] ?? "rule", name: rest.join("/") };
}
function supports(harness, type) {
  return LAYOUTS[harness].roots[type] !== undefined;
}
function rootOf(r, harness, type) {
  return LAYOUTS[harness].roots[type]?.(r);
}
function rootOfKey(r, key) {
  if (isPluginKey(key))
    return r.scope === "project" ? r.pluginRoot : undefined;
  const k = parseLockKey(key);
  return k.harness ? rootOf(r, k.harness, k.type) : undefined;
}
function receivers(active, type, scope) {
  return active.filter((h) => supports(h, type) && servedVia(active, h, type, scope) === undefined);
}
function servedVia(active, harness, type, scope) {
  const via = scope === "project" ? LAYOUTS[harness].projectVia?.[type] : undefined;
  return via !== undefined && active.includes(via) ? via : undefined;
}
function isBlockType(harness, type) {
  return LAYOUTS[harness].blockTypes?.includes(type) ?? false;
}
function allRoots(r) {
  const roots = new Set;
  for (const h of HARNESSES) {
    if (LAYOUTS[h].noGitignoreBlock)
      continue;
    for (const f of Object.values(LAYOUTS[h].roots))
      if (f)
        roots.add(f(r));
  }
  return [...roots];
}
function targetGaps(keys, active, scope = "user") {
  const set = new Set(keys);
  const gaps = [];
  for (const key of keys) {
    const k = parseLockKey(key);
    if (!k.harness || !supports(k.harness, k.type))
      continue;
    const receiving = receivers(active, k.type, scope);
    if (!receiving.includes(k.harness)) {
      gaps.push({ key });
      continue;
    }
    for (const h of receiving) {
      const missing = lockKey(h, k.target);
      if (!set.has(missing))
        gaps.push({ key, missing });
    }
  }
  return gaps;
}

// src/agentsmd.ts
import { lstatSync as lstatSync3, readFileSync as readFileSync4 } from "fs";
import { join as join5 } from "path";
var BEGIN2 = "<!-- skilletor:begin -->";
var END2 = "<!-- skilletor:end -->";
var NOTE = "<!-- managed by skilletor \u2014 edits inside are overwritten -->";
var RULES_FILE = "skilletor-rules.md";
var RULES_MARKER = "<!-- skilletor:rules";
var RULES_NOTE = "<!-- managed by skilletor \u2014 edits are overwritten; change the rule in its source -->";
var RULE_RE = /^<!-- skilletor:rule (\S+) source=(.*) -->$/;
var MARKER_LINE = /^<!-- skilletor:(begin|end|rules?)\b/;

class BlockError extends Error {
  name = "BlockError";
}
function normalizeSection(text) {
  return text.replace(/^(?:[ \t]*\r?\n)+/, "").replace(/\s+$/, "") + `
`;
}
function parseSections(lines) {
  const sections = new Map;
  let current;
  const flush = () => {
    if (current)
      sections.set(current.name, { source: current.source, text: normalizeSection(current.lines.join(`
`)) });
  };
  for (const line of lines) {
    const m = RULE_RE.exec(line.trim());
    if (m) {
      flush();
      current = { name: m[1], source: m[2], lines: [] };
    } else if (current) {
      current.lines.push(line);
    }
  }
  flush();
  return sections;
}
function rulesFileText(scope, sections) {
  if (sections.length === 0)
    return null;
  const out = [`${RULES_MARKER} scope=${scope} -->`, RULES_NOTE, ""];
  for (const s of sections) {
    out.push(`<!-- skilletor:rule ${s.name} source=${s.source} -->`, ...s.text.replace(/\n$/, "").split(`
`), "");
  }
  return out.join(`
`).replace(/\n+$/, "") + `
`;
}
function parseRulesFile(text) {
  return parseSections(text.split(`
`));
}
function pointerLines(scope, file) {
  return [
    NOTE,
    `Additional rules for ${scope === "user" ? "all projects" : "this project"} are managed by skilletor. They are normally provided at`,
    `session start as a developer message beginning with \`${RULES_MARKER}\`. If that message`,
    "is not in your context (for example after context compaction), read",
    `\`${file}\` before you start a task, and follow it.`
  ];
}
function parseBlock(text) {
  const lines = text.split(`
`);
  const begins = [];
  const ends = [];
  lines.forEach((l, i) => {
    const t = l.trim();
    if (t === BEGIN2)
      begins.push(i);
    else if (t === END2)
      ends.push(i);
  });
  if (begins.length === 0 && ends.length === 0)
    return null;
  if (begins.length > 1)
    throw new BlockError(`"${BEGIN2}" appears ${begins.length} times`);
  if (ends.length > 1)
    throw new BlockError(`"${END2}" appears ${ends.length} times`);
  if (begins.length === 0)
    throw new BlockError(`"${END2}" without "${BEGIN2}"`);
  if (ends.length === 0)
    throw new BlockError(`"${BEGIN2}" without "${END2}"`);
  const begin = begins[0];
  const end = ends[0];
  if (end < begin)
    throw new BlockError(`"${END2}" before "${BEGIN2}"`);
  return { begin, end, sections: parseSections(lines.slice(begin + 1, end)) };
}
function withBlock(text, body) {
  const block = body ? [BEGIN2, ...body, END2] : null;
  if (text === null)
    return block ? block.join(`
`) + `
` : null;
  const parsed = parseBlock(text);
  const lines = text.split(`
`);
  let out;
  if (parsed) {
    const before = lines.slice(0, parsed.begin);
    const after = lines.slice(parsed.end + 1);
    out = [...before, ...block ?? [], ...after].join(`
`);
    if (!block && after.every((l) => l.trim() === ""))
      out = out.replace(/\s*$/, `
`);
  } else {
    if (!block)
      return text;
    const base = text.replace(/\s*$/, "");
    out = (base.length ? base + `

` : "") + block.join(`
`) + `
`;
  }
  return out.trim() === "" ? null : out;
}
function inspectAgentsMd(path) {
  let st;
  try {
    st = lstatSync3(path);
  } catch (err) {
    if (err.code === "ENOENT")
      return { ok: true, text: null, parsed: null };
    return { ok: false, reason: `unreadable (${err.message})` };
  }
  if (st.isSymbolicLink())
    return { ok: false, reason: "is a symlink (skilletor does not write through it)" };
  if (st.isDirectory())
    return { ok: false, reason: "is a directory" };
  if (!st.isFile())
    return { ok: false, reason: "is not a regular file" };
  let text;
  try {
    text = readFileSync4(path, "utf8");
  } catch (err) {
    return { ok: false, reason: `unreadable (${err.message})` };
  }
  try {
    return { ok: true, text, parsed: parseBlock(text) };
  } catch (err) {
    return { ok: false, reason: `malformed skilletor markers: ${err.message}` };
  }
}
function readConfigToml(codexHome) {
  try {
    return readFileSync4(join5(codexHome, "config.toml"), "utf8");
  } catch {
    return;
  }
}
function projectDocLimit(codexHome) {
  const text = readConfigToml(codexHome);
  if (text === undefined)
    return 32768;
  for (const line of text.split(`
`)) {
    if (/^\s*\[/.test(line))
      break;
    const m = /^\s*project_doc_max_bytes\s*=\s*(\d+)\s*(?:#.*)?$/.exec(line);
    if (m)
      return Number(m[1]);
  }
  return 32768;
}
var isSessionStartKey = (key) => key.startsWith("skilletor@") && key.includes(":session_start:");
var QUOTED_KEY = /^\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')/;
var TRUSTED_HASH = /^\s*trusted_hash\s*=\s*["']/;
function codexHookTrusted(codexHome) {
  const text = readConfigToml(codexHome);
  if (text === undefined)
    return false;
  let table = "other";
  for (const line of text.split(`
`)) {
    const header = /^\s*\[\s*([^\[\]]*?)\s*\]\s*(?:#.*)?$/.exec(line);
    if (header) {
      const name = header[1];
      const m = /^hooks\s*\.\s*state\s*\.\s*(?:"((?:[^"\\]|\\.)*)"|'([^']*)')$/.exec(name);
      if (m)
        table = isSessionStartKey(m[1] ?? m[2]) ? "hook" : "other";
      else
        table = /^hooks\s*\.\s*state$/.test(name) ? "state" : "other";
      continue;
    }
    if (table === "hook" && TRUSTED_HASH.test(line))
      return true;
    if (table === "state") {
      const k = QUOTED_KEY.exec(line);
      if (k && isSessionStartKey(k[1] ?? k[2]) && /\btrusted_hash\s*=\s*["']/.test(line.slice(k[0].length)))
        return true;
    }
  }
  return false;
}

// src/frontmatter.ts
class FrontmatterError extends Error {
  name = "FrontmatterError";
}

class YamlFloat {
  value;
  constructor(value) {
    this.value = value;
  }
}
function setOwn(record, key, value) {
  Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true });
}
var OPEN = /^---[ \t]*\r?\n/;
var CLOSE = /^---[ \t]*(?:\r?\n|$)/gm;
function splitFrontmatter(text) {
  const open = OPEN.exec(text);
  if (!open)
    return { data: {}, body: text };
  CLOSE.lastIndex = open[0].length;
  const close = CLOSE.exec(text);
  if (!close)
    throw new FrontmatterError("frontmatter: no closing --- line");
  const yaml = text.slice(open[0].length, close.index);
  const body = text.slice(close.index + close[0].length).replace(/^(?:[ \t]*\r?\n)+/, "");
  return { data: parseYaml2(yaml, 2, "frontmatter line"), body };
}
function fail(line, message) {
  throw new FrontmatterError(`${line?.label ?? "line"} ${line?.no ?? "?"}: ${message}`);
}
function indentOf(line) {
  const m = /^[ \t]*/.exec(line.raw)[0];
  if (m.includes("\t"))
    fail(line, "tabs are not allowed in indentation");
  return m.length;
}
function skippable(line) {
  const t = line.raw.trim();
  return t === "" || t.startsWith("#");
}
function isSeqItem(text) {
  return text === "-" || text.startsWith("- ");
}
var KEY_RE = /^(?:"((?:[^"\\]|\\.)*)"|'((?:[^']|'')*)'|([^\s"'#&*!|>[\]{},?:-][^:#]*?))[ \t]*:(?:[ \t]+(.*))?$/;
function parseYaml2(yaml, firstLine, label) {
  const lines = yaml.split(/\r?\n/).map((raw, i) => ({ no: i + firstLine, raw, label }));
  const p = new Parser(lines);
  const [value, pos] = p.mapping(0, 0);
  if (pos < lines.length)
    fail(lines[pos], "unexpected content");
  return value;
}

class Parser {
  lines;
  constructor(lines) {
    this.lines = lines;
  }
  nextContent(pos) {
    while (pos < this.lines.length && skippable(this.lines[pos]))
      pos++;
    return pos;
  }
  mapping(start, indent) {
    const obj = {};
    let pos = start;
    for (;; ) {
      pos = this.nextContent(pos);
      if (pos >= this.lines.length)
        break;
      const line = this.lines[pos];
      const ind = indentOf(line);
      if (ind < indent)
        break;
      if (ind > indent)
        fail(line, "unexpected indentation");
      const text = line.raw.slice(ind);
      if (isSeqItem(text))
        fail(line, "unexpected sequence item");
      const m = KEY_RE.exec(text);
      if (!m)
        fail(line, "expected `key: value`");
      const key = m[1] !== undefined ? unescapeDouble(m[1], line) : m[2] !== undefined ? m[2].replace(/''/g, "'") : m[3].trim();
      if (Object.hasOwn(obj, key))
        fail(line, `duplicate key "${key}"`);
      const [value, next] = this.value(m[4] ?? "", pos + 1, indent, line);
      setOwn(obj, key, value);
      pos = next;
    }
    return [obj, pos];
  }
  value(rest, pos, indent, line) {
    const r = rest.trim();
    if (r.startsWith("|") || r.startsWith(">"))
      return this.blockScalar(r, pos, indent, line);
    if (r === "" || r.startsWith("#")) {
      const q = this.nextContent(pos);
      if (q >= this.lines.length)
        return [null, q];
      const next = this.lines[q];
      const ind = indentOf(next);
      const text = next.raw.slice(ind);
      if (ind > indent)
        return isSeqItem(text) ? this.sequence(q, ind) : this.mapping(q, ind);
      if (ind === indent && isSeqItem(text))
        return this.sequence(q, ind);
      return [null, q];
    }
    const parts = [r];
    let p = pos;
    for (;; ) {
      const q = this.nextContent(p);
      if (q >= this.lines.length || indentOf(this.lines[q]) <= indent)
        break;
      parts.push(this.lines[q].raw.trim());
      p = q + 1;
    }
    if (parts.length === 1)
      return [inline(r, line), pos];
    if (/^["'[{]/.test(r))
      return [inline(parts.join(" "), line), p];
    if (/^[&*!]/.test(r))
      fail(line, "anchors, aliases and tags are not supported");
    return [parts.map((s) => stripComment(s)).join(" "), p];
  }
  sequence(start, indent) {
    const arr = [];
    let pos = start;
    for (;; ) {
      pos = this.nextContent(pos);
      if (pos >= this.lines.length)
        break;
      const line = this.lines[pos];
      const ind = indentOf(line);
      if (ind < indent)
        break;
      if (ind > indent)
        fail(line, "unexpected indentation in a sequence");
      const text = line.raw.slice(ind);
      if (!isSeqItem(text))
        break;
      const item = text.slice(1).trim();
      if (item === "" || item.startsWith("#"))
        fail(line, "nested blocks inside sequences are not supported");
      if (KEY_RE.test(item))
        fail(line, "mappings inside sequences are not supported");
      if (/^[[{]/.test(item))
        fail(line, "nested collections are not supported");
      arr.push(inline(item, line));
      pos++;
    }
    return [arr, pos];
  }
  blockScalar(header, pos, indent, line) {
    const h = /^([|>])([+-]?)([1-9]?)[ \t]*(?:#.*)?$/.exec(header);
    if (!h)
      fail(line, `unsupported block scalar header "${header}"`);
    const folded = h[1] === ">";
    const chomp = h[2];
    let contentIndent = h[3] ? indent + Number(h[3]) : -1;
    const collected = [];
    let p = pos;
    while (p < this.lines.length) {
      const l = this.lines[p];
      if (l.raw.trim() === "") {
        collected.push(l);
        p++;
        continue;
      }
      const ind = indentOf(l);
      if (ind <= indent)
        break;
      if (contentIndent === -1)
        contentIndent = ind;
      if (ind < contentIndent)
        fail(l, "block scalar line is less indented than its first line");
      collected.push(l);
      p++;
    }
    const texts = collected.map((l) => l.raw.trim() === "" ? "" : l.raw.slice(contentIndent));
    let trailing = 0;
    while (texts.length && texts[texts.length - 1] === "") {
      texts.pop();
      trailing++;
    }
    let body;
    if (!folded) {
      body = texts.join(`
`);
    } else {
      body = "";
      let pending = 0;
      let first = true;
      let prevMore = false;
      for (const t of texts) {
        if (t === "") {
          pending++;
          continue;
        }
        const more = t.startsWith(" ") || t.startsWith("\t");
        if (first)
          body = t;
        else if (pending > 0)
          body += `
`.repeat(pending) + t;
        else if (more || prevMore)
          body += `
` + t;
        else
          body += " " + t;
        first = false;
        pending = 0;
        prevMore = more;
      }
    }
    if (chomp === "-")
      return [body, p];
    if (body === "" && chomp !== "+")
      return ["", p];
    return [body + `
` + (chomp === "+" ? `
`.repeat(trailing) : ""), p];
  }
}
function stripComment(s) {
  const i = s.search(/(^|[ \t])#/);
  return (i === -1 ? s : s.slice(0, i)).trim();
}
function typedPlain(s) {
  if (s === "" || s === "~" || /^(null|Null|NULL)$/.test(s))
    return null;
  if (/^(true|True|TRUE)$/.test(s))
    return true;
  if (/^(false|False|FALSE)$/.test(s))
    return false;
  if (/^[-+]?[0-9]+$/.test(s)) {
    const n = Number(s);
    return Number.isSafeInteger(n) ? n : s;
  }
  if (/^[-+]?(\.[0-9]+|[0-9]+\.[0-9]*|[0-9]+(?=[eE]))([eE][-+]?[0-9]+)?$/.test(s))
    return new YamlFloat(Number(s));
  return s;
}
var ESCAPES = {
  "0": "\x00",
  a: "\x07",
  b: "\b",
  t: "\t",
  "\t": "\t",
  n: `
`,
  v: "\v",
  f: "\f",
  r: "\r",
  e: "\x1B",
  " ": " ",
  '"': '"',
  "/": "/",
  "\\": "\\",
  N: "\x85",
  _: "\xA0",
  L: "\u2028",
  P: "\u2029"
};
function unescapeDouble(s, line) {
  let out = "";
  for (let i = 0;i < s.length; i++) {
    const ch = s[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }
    const e = s[++i];
    if (e === undefined)
      fail(line, "dangling backslash in a double-quoted string");
    const hexLen = e === "x" ? 2 : e === "u" ? 4 : e === "U" ? 8 : 0;
    if (hexLen) {
      const hex = s.slice(i + 1, i + 1 + hexLen);
      if (!new RegExp(`^[0-9a-fA-F]{${hexLen}}$`).test(hex))
        fail(line, `bad \\${e} escape`);
      const cp = parseInt(hex, 16);
      if (cp > 1114111)
        fail(line, `bad \\${e} escape`);
      out += String.fromCodePoint(cp);
      i += hexLen;
    } else if (e in ESCAPES) {
      out += ESCAPES[e];
    } else {
      fail(line, `unknown escape \\${e}`);
    }
  }
  return out;
}
function quoted(s, i, line) {
  const q = s[i];
  let j = i + 1;
  if (q === "'") {
    let out = "";
    for (;; ) {
      if (j >= s.length)
        fail(line, "unterminated single-quoted string");
      if (s[j] === "'") {
        if (s[j + 1] === "'") {
          out += "'";
          j += 2;
          continue;
        }
        return [out, j + 1];
      }
      out += s[j++];
    }
  }
  for (;; ) {
    if (j >= s.length)
      fail(line, "unterminated double-quoted string");
    if (s[j] === "\\") {
      j += 2;
      continue;
    }
    if (s[j] === '"')
      return [unescapeDouble(s.slice(i + 1, j), line), j + 1];
    j++;
  }
}
function assertEnd(s, i, line) {
  const rest = s.slice(i).trim();
  if (rest !== "" && !rest.startsWith("#"))
    fail(line, `unexpected text after a value: "${rest}"`);
}
function flowScalar(s, i, closer, line) {
  while (s[i] === " " || s[i] === "\t")
    i++;
  if (s[i] === '"' || s[i] === "'") {
    const [v, j] = quoted(s, i, line);
    return [v, j];
  }
  if (s[i] === "[" || s[i] === "{")
    fail(line, "nested collections are not supported");
  let j = i;
  while (j < s.length && s[j] !== "," && s[j] !== closer)
    j++;
  return [typedPlain(s.slice(i, j).trim()), j];
}
function flowSeparator(s, j, closer, line) {
  while (s[j] === " " || s[j] === "\t")
    j++;
  if (s[j] === ",")
    return [false, j + 1];
  if (s[j] === closer)
    return [true, j + 1];
  return fail(line, `expected "," or "${closer}"`);
}
function inline(value, line) {
  const s = value.trim();
  if (/^[&*!]/.test(s))
    fail(line, "anchors, aliases and tags are not supported");
  if (s.startsWith('"') || s.startsWith("'")) {
    const [v, j] = quoted(s, 0, line);
    assertEnd(s, j, line);
    return v;
  }
  if (s.startsWith("[")) {
    const arr = [];
    let j = 1;
    if (/^\[\s*\]/.test(s)) {
      assertEnd(s, s.indexOf("]") + 1, line);
      return arr;
    }
    for (;; ) {
      const [v, k] = flowScalar(s, j, "]", line);
      arr.push(v);
      const [done, n] = flowSeparator(s, k, "]", line);
      j = n;
      if (done)
        break;
    }
    assertEnd(s, j, line);
    return arr;
  }
  if (s.startsWith("{")) {
    const obj = {};
    let j = 1;
    if (/^\{\s*\}/.test(s)) {
      assertEnd(s, s.indexOf("}") + 1, line);
      return obj;
    }
    for (;; ) {
      while (s[j] === " ")
        j++;
      const colon = s.indexOf(":", j);
      if (colon === -1)
        fail(line, "expected `key: value` in a flow mapping");
      const key = s.slice(j, colon).trim().replace(/^(["'])(.*)\1$/, "$2");
      if (key === "" || /[,{}[\]]/.test(key))
        fail(line, "bad key in a flow mapping");
      const [v, k] = flowScalar(s, colon + 1, "}", line);
      setOwn(obj, key, v);
      const [done, n] = flowSeparator(s, k, "}", line);
      j = n;
      if (done)
        break;
    }
    assertEnd(s, j, line);
    return obj;
  }
  return typedPlain(stripComment(s));
}

// src/toml.ts
class TomlWriteError extends Error {
  name = "TomlWriteError";
}

class TomlFloat {
  value;
  constructor(value) {
    this.value = value;
  }
}
var BARE_KEY = /^[A-Za-z0-9_-]+$/;
function tomlKey(key) {
  return BARE_KEY.test(key) ? key : basicString(key);
}
function escapeBasic(s, keepNewlines) {
  let out = "";
  for (const ch of s) {
    const code = ch.codePointAt(0);
    if (ch === "\\")
      out += "\\\\";
    else if (ch === '"')
      out += "\\\"";
    else if (ch === `
`)
      out += keepNewlines ? `
` : "\\n";
    else if (ch === "\t")
      out += keepNewlines ? "\t" : "\\t";
    else if (ch === "\r")
      out += "\\r";
    else if (code < 32 || code === 127)
      out += "\\u" + code.toString(16).padStart(4, "0").toUpperCase();
    else
      out += ch;
  }
  return out;
}
function basicString(s) {
  return `"${escapeBasic(s, false)}"`;
}
var LITERAL_UNSAFE = /[\u0000-\u0008\u000a-\u001f\u007f]/;
function multilineString(s) {
  const literalOk = !s.includes("'''") && !s.endsWith("'") && !LITERAL_UNSAFE.test(s.replace(/\n/g, ""));
  if (literalOk)
    return `'''
${s}'''`;
  return `"""
${escapeBasic(s, true)}"""`;
}
function scalar(v, where, multiline) {
  if (typeof v === "string")
    return multiline ? multilineString(v) : basicString(v);
  if (typeof v === "boolean")
    return v ? "true" : "false";
  if (typeof v === "number") {
    if (!Number.isSafeInteger(v))
      throw new TomlWriteError(`${where}: ${v} is not an integer (use TomlFloat)`);
    return String(v);
  }
  if (v instanceof TomlFloat) {
    if (!Number.isFinite(v.value))
      throw new TomlWriteError(`${where}: ${v.value} is not a finite float`);
    const text = String(v.value);
    return /[.eE]/.test(text) ? text : `${text}.0`;
  }
  throw new TomlWriteError(`${where}: unsupported value ${JSON.stringify(v)}`);
}
function value(v, where, multiline) {
  if (Array.isArray(v)) {
    for (const item of v)
      if (typeof item !== "string")
        throw new TomlWriteError(`${where}: only string arrays are supported`);
    return `[${v.map(basicString).join(", ")}]`;
  }
  return scalar(v, where, multiline);
}
function isTable(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof TomlFloat);
}
function stringifyToml(table, opts = {}) {
  const ml = new Set(opts.multiline ?? []);
  const lines = [];
  const tables = [];
  for (const [k, v] of Object.entries(table)) {
    if (isTable(v))
      tables.push([k, v]);
    else
      lines.push(`${tomlKey(k)} = ${value(v, k, ml.has(k))}`);
  }
  for (const [k, t] of tables) {
    lines.push("", `[${tomlKey(k)}]`);
    for (const [sk, sv] of Object.entries(t)) {
      if (isTable(sv))
        throw new TomlWriteError(`${k}.${sk}: nested tables are not supported`);
      lines.push(`${tomlKey(sk)} = ${value(sv, `${k}.${sk}`, false)}`);
    }
  }
  return lines.join(`
`) + `
`;
}

// src/convert.ts
class ConvertError extends Error {
  name = "ConvertError";
}
function setOwn2(record, key, value) {
  Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true });
}
function tomlLeaf(v) {
  if (typeof v === "string" || typeof v === "boolean")
    return v;
  if (typeof v === "number")
    return v;
  if (v instanceof YamlFloat)
    return new TomlFloat(v.value);
  if (v === null)
    return { reason: "null has no TOML form" };
  if (Array.isArray(v)) {
    return v.every((x) => typeof x === "string") ? v : { reason: "only arrays of strings are supported" };
  }
  return { reason: "nested tables are not supported" };
}
function isReason(leaf) {
  return typeof leaf === "object" && !Array.isArray(leaf) && !(leaf instanceof TomlFloat);
}
function isMapping(v) {
  return v !== null && v !== undefined && typeof v === "object" && !Array.isArray(v) && !(v instanceof YamlFloat);
}
function asText(v) {
  if (v === undefined || v === null || typeof v === "object")
    return;
  return String(v);
}
function codexAgentToml(markdown, itemName) {
  let fm;
  try {
    fm = splitFrontmatter(markdown);
  } catch (err) {
    if (err instanceof FrontmatterError)
      throw new ConvertError(err.message);
    throw err;
  }
  const { data, body } = fm;
  const warnings = [];
  const top = {
    name: asText(data.name) || itemName,
    description: asText(data.description) ?? ""
  };
  const tables = {};
  let instructions = body;
  const codex = data.codex;
  if (codex !== undefined && !isMapping(codex)) {
    warnings.push("codex: must be a mapping; ignored");
  } else if (codex) {
    for (const [key, v] of Object.entries(codex)) {
      if (isMapping(v) && (Object.hasOwn(top, key) || key === "developer_instructions" || Object.hasOwn(tables, key))) {
        warnings.push(`codex.${key}: a table cannot replace the ${key} key; dropped`);
        continue;
      }
      if (isMapping(v)) {
        const t = {};
        for (const [sk, sv] of Object.entries(v)) {
          const leaf = tomlLeaf(sv);
          if (isReason(leaf)) {
            warnings.push(`codex.${key}.${sk}: ${leaf.reason}; dropped`);
          } else {
            setOwn2(t, sk, leaf);
          }
        }
        setOwn2(tables, key, t);
        continue;
      }
      const leaf = tomlLeaf(v);
      if (isReason(leaf)) {
        warnings.push(`codex.${key}: ${leaf.reason}; dropped`);
      } else if (key === "developer_instructions") {
        instructions = leaf;
      } else {
        setOwn2(top, key, leaf);
      }
    }
  }
  if (typeof top.name !== "string" || top.name.trim() === "")
    throw new ConvertError("name must be a non-empty string");
  if (typeof top.description !== "string" || top.description.trim() === "") {
    throw new ConvertError("has no description (Codex rejects an agent role without one)");
  }
  if (typeof instructions !== "string")
    throw new ConvertError("developer_instructions must be a string");
  if (instructions.trim() === "")
    return { warnings };
  const rest = { developer_instructions: instructions, ...tables };
  const text = stringifyToml(top) + stringifyToml(rest, { multiline: ["developer_instructions"] });
  return { toml: text, warnings };
}
function codexRuleSection(markdown, itemName) {
  let fm;
  try {
    fm = splitFrontmatter(markdown);
  } catch (err) {
    if (err instanceof FrontmatterError)
      throw new ConvertError(err.message);
    throw err;
  }
  if (fm.body.trim() === "")
    return;
  if (fm.body.split(`
`).some((l) => MARKER_LINE.test(l.trim()))) {
    throw new ConvertError(`rule ${itemName} contains a skilletor marker line; it would break the rules file`);
  }
  const raw = fm.data.paths;
  const paths = (Array.isArray(raw) ? raw : raw === undefined || raw === null ? [] : [raw]).map((p) => String(p));
  const lead = paths.length ? `Applies when working with files matching: ${paths.map((p) => `\`${p}\``).join(", ")}.

` : "";
  return normalizeSection(lead + fm.body);
}
function convertForTarget(harness, type, name, output) {
  if (harness === "codex" && type === "rule") {
    const md = output.get(`rules/${name}.md`);
    if (md === undefined)
      throw new ConvertError(`rules/${name}.md missing from the build`);
    const section = codexRuleSection(md.toString("utf8"), name);
    const out = new Map;
    if (section !== undefined)
      out.set(RULES_FILE, Buffer.from(section, "utf8"));
    return { output: out, skipped: section === undefined, warnings: [] };
  }
  if (harness !== "codex" || type !== "agent")
    return { output, skipped: false, warnings: [] };
  const md = output.get(`agents/${name}.md`);
  if (md === undefined)
    throw new ConvertError(`agents/${name}.md missing from the build`);
  const conv = codexAgentToml(md.toString("utf8"), name);
  const out = new Map;
  if (conv.toml !== undefined)
    out.set(`agents/${name}.toml`, Buffer.from(conv.toml, "utf8"));
  return { output: out, skipped: conv.toml === undefined, warnings: conv.warnings };
}

// src/sources/local.ts
import { existsSync as existsSync4, statSync as statSync2 } from "fs";
import { join as join6 } from "path";
function expandHome(path, home) {
  if (path === "~")
    return home;
  if (path.startsWith("~/") || process.platform === "win32" && path.startsWith("~\\")) {
    return join6(home, path.slice(2));
  }
  return path;
}

class LocalSource {
  dir;
  constructor(localPath, home) {
    this.dir = home === undefined ? localPath : expandHome(localPath, home);
  }
  exists() {
    try {
      return statSync2(this.dir).isDirectory();
    } catch {
      return false;
    }
  }
  async resolve() {
    if (!existsSync4(this.dir)) {
      throw new Error(`local source directory does not exist: ${this.dir}`);
    }
    return { dir: this.dir, version: "local" };
  }
  async check(_cachedVersion) {
    return true;
  }
}

// src/sources/git.ts
import { execFile } from "child_process";
import { createHash as createHash2 } from "crypto";
import { existsSync as existsSync5, lstatSync as lstatSync4, mkdirSync as mkdirSync2, readdirSync as readdirSync2, rmSync as rmSync3 } from "fs";
import { join as join7, resolve as resolvePath2 } from "path";
var DEFAULT_TIMEOUT_MS = 60000;
var STOPS = ["SIGTERM", "SIGINT", "SIGHUP"];
var END_TREE = process.platform === "win32";
var END_TREE_GRACE_MS = 2000;
var CHECKOUT_AS_IS = process.platform === "win32" ? ["-c", "core.autocrlf=false", "-c", "core.eol=lf", "-c", "core.longpaths=true"] : [];
function gitCacheName(url, ref) {
  const identity = ref ? JSON.stringify([url, ref]) : url;
  return createHash2("sha256").update(identity).digest("hex").slice(0, 16);
}
var ORIGIN_REFSPEC = "+refs/heads/*:refs/remotes/origin/*";

class CacheRejected extends Error {
}
function endTree(child, killTree = taskkillTree, graceMs = END_TREE_GRACE_MS) {
  if (child.pid === undefined)
    return;
  killTree(child.pid).catch(() => {
    if (child.exitCode === null && child.signalCode === null)
      child.kill();
  }).finally(() => {
    setTimeout(() => {
      child.stdout?.destroy();
      child.stderr?.destroy();
    }, graceMs).unref();
  });
}
function taskkillTree(pid) {
  const taskkill = join7(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe");
  return new Promise((done, fail) => {
    execFile(taskkill, ["/PID", String(pid), "/T", "/F"], { windowsHide: true, timeout: END_TREE_GRACE_MS }, (err) => err ? fail(err) : done());
  });
}

class GitSource {
  opts;
  constructor(opts) {
    this.opts = opts;
  }
  cacheDir() {
    return join7(this.opts.cacheRoot, gitCacheName(this.opts.url, this.opts.ref));
  }
  run(cwd, args, timeoutMs, env = {}) {
    const limit = timeoutMs ?? this.opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    return new Promise((resolvePromise, reject) => {
      let timer;
      const child = execFile("git", [...CHECKOUT_AS_IS, ...args], {
        cwd: cwd || undefined,
        ...END_TREE ? {} : { timeout: limit },
        env: gitEnv({ ...cwd ? { GIT_CEILING_DIRECTORIES: resolvePath2(cwd, "..") } : {}, ...env }),
        maxBuffer: 32 * 1024 * 1024,
        windowsHide: true
      }, (err, stdout, stderr) => {
        clearTimeout(timer);
        if (err?.signal && !err.killed && STOPS.includes(err.signal) && process.platform !== "win32") {
          process.kill(process.pid, err.signal);
        }
        if (err)
          reject(new Error(`git ${args.join(" ")}: ${stderr.toString().trim() || err.message.trim()}`));
        else
          resolvePromise(stdout.toString());
      });
      if (END_TREE && limit > 0)
        timer = setTimeout(() => endTree(child), limit);
    });
  }
  isRepo(dir) {
    return existsSync5(join7(dir, ".git"));
  }
  async resolve() {
    const dir = this.cacheDir();
    const ref = this.opts.ref;
    try {
      if (!this.isRepo(dir)) {
        mkdirSync2(dir, { recursive: true });
        await this.run(dir, ["init", "-q"]);
        await this.run(dir, ["remote", "add", "--", "origin", this.opts.url]);
      } else {
        await this.repair(dir);
      }
      let resetTarget = "FETCH_HEAD";
      if (ref && isCommitish(ref)) {
        try {
          await this.run(dir, ["fetch", "--depth", "1", "--", "origin", ref]);
        } catch {
          await this.run(dir, ["fetch", "origin"]);
          resetTarget = ref;
        }
      } else {
        await this.run(dir, ["fetch", "--depth", "1", "--", "origin", ref ?? "HEAD"]);
      }
      await this.run(dir, ["reset", "--hard", resetTarget]);
      await this.run(dir, ["clean", "-ffdxq"]);
      return { dir, version: await this.version(dir) };
    } catch (err) {
      if (this.isRepo(dir)) {
        try {
          const version = await this.version(dir);
          await this.restore(dir);
          return { dir, version, warning: `git fetch failed for ${this.opts.url}, using cache (${err.message})` };
        } catch (cacheError) {
          if (cacheError instanceof CacheRejected) {
            throw new Error(`git source ${this.opts.url} failed: ${err.message}; ` + `cache rejected (${cacheError.message})`);
          }
        }
      }
      throw new Error(`git source ${this.opts.url} failed: ${err.message}`);
    }
  }
  async repair(dir) {
    const origin = await this.run(dir, ["config", "--local", "-z", "--get-regexp", "^remote\\.origin\\.(url|fetch)$"]).then(configEntries, () => new Map);
    const url = origin.get("remote.origin.url");
    if (url === undefined) {
      await this.run(dir, ["init", "-q"]);
      await this.run(dir, ["remote", "add", "--", "origin", this.opts.url]);
      return;
    }
    if (url !== this.opts.url)
      await this.run(dir, ["remote", "set-url", "--", "origin", this.opts.url]);
    if (!origin.has("remote.origin.fetch"))
      await this.run(dir, ["config", "--local", "remote.origin.fetch", ORIGIN_REFSPEC]);
  }
  async restore(dir) {
    const status = ["status", "--porcelain", "--ignored", "--untracked-files=normal"];
    const clean = await this.run(dir, status, undefined, { GIT_OPTIONAL_LOCKS: "0" }).then((out) => out === "", () => false);
    if (clean)
      return;
    try {
      await this.run(dir, ["reset", "--hard", "HEAD"]);
      await this.run(dir, ["clean", "-ffdxq"]);
    } catch (err) {
      throw new CacheRejected(`its checkout cannot be brought back to HEAD: ${err.message}`);
    }
  }
  async version(dir) {
    const ref = this.opts.ref;
    if (ref && isCommitish(ref)) {
      const head = (await this.run(dir, ["rev-parse", "--verify", "HEAD^{commit}"])).trim();
      const pin = await this.run(dir, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`]).then((out) => out.trim(), () => "");
      const byName = ref.length < 40 && (pin === "" || pin === head);
      const held = head.startsWith(ref.toLowerCase()) ? pin === head : byName;
      if (!held)
        throw new CacheRejected(`cached commit ${head} does not match requested pin ${ref}`);
    }
    const sha = (await this.run(dir, ["rev-parse", "--short", "HEAD"])).trim();
    return `git:${sha}`;
  }
  async check(cachedVersion) {
    if (!cachedVersion)
      return true;
    const ref = this.opts.ref;
    const cached = cachedVersion.replace(/^git:/, "").toLowerCase();
    if (ref && isCommitish(ref) && samePrefix(cached, ref.toLowerCase()))
      return false;
    const name = ref ?? "HEAD";
    const patterns = [name, `${name}/HEAD`].flatMap((p) => [p, `${p}^{}`]);
    const out = await this.run("", ["ls-remote", "--", this.opts.url, ...patterns], this.opts.timeoutMs);
    const remote = remoteCommit(out, name);
    return !(cached.length > 0 && remote.startsWith(cached));
  }
}
var REF_RULES = [
  (r) => r,
  (r) => `refs/${r}`,
  (r) => `refs/tags/${r}`,
  (r) => `refs/heads/${r}`,
  (r) => `refs/remotes/${r}`,
  (r) => `refs/remotes/${r}/HEAD`
];
function remoteCommit(lsRemote, ref) {
  const shas = new Map;
  for (const line of lsRemote.split(`
`)) {
    const [sha, name] = line.split("\t");
    if (sha && name)
      shas.set(name, sha.toLowerCase());
  }
  for (const rule of REF_RULES) {
    const name = rule(ref);
    const sha = shas.get(`${name}^{}`) ?? shas.get(name);
    if (sha)
      return sha;
  }
  return "";
}
var CACHE_NAME = /^[0-9a-f]{16}$/;
var LOCK_FILES = [
  "index.lock",
  "shallow.lock",
  "config.lock",
  "HEAD.lock",
  "ORIG_HEAD.lock",
  "packed-refs.lock",
  join7("reftable", "tables.list.lock")
];
var STALE_LOCK_MS = 5 * 60000;
function sweepGitCache(cacheRoot) {
  let names;
  try {
    names = readdirSync2(cacheRoot);
  } catch {
    return;
  }
  const now = Date.now();
  for (const name of names) {
    if (!CACHE_NAME.test(name))
      continue;
    const gitDir = join7(cacheRoot, name, ".git");
    try {
      if (!lstatSync4(gitDir).isDirectory())
        continue;
    } catch {
      continue;
    }
    for (const path of [...LOCK_FILES.map((f) => join7(gitDir, f)), ...refLocks(join7(gitDir, "refs"))]) {
      try {
        const st = lstatSync4(path);
        if (st.isFile() && now - st.mtimeMs > STALE_LOCK_MS)
          rmSync3(path, { force: true });
      } catch {}
    }
  }
}
function refLocks(dir) {
  let entries;
  try {
    entries = readdirSync2(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const out = [];
  for (const e of entries) {
    const path = join7(dir, e.name);
    if (e.isDirectory())
      out.push(...refLocks(path));
    else if (e.isFile() && e.name.endsWith(".lock"))
      out.push(path);
  }
  return out;
}
function configEntries(out) {
  const entries = new Map;
  for (const entry of out.split("\x00")) {
    if (entry === "")
      continue;
    const nl = entry.indexOf(`
`);
    entries.set(nl < 0 ? entry : entry.slice(0, nl), nl < 0 ? "" : entry.slice(nl + 1));
  }
  return entries;
}
function isCommitish(ref) {
  return /^[0-9a-f]{7,40}$/i.test(ref);
}
function samePrefix(a, b) {
  return a.length > 0 && b.length > 0 && (a.startsWith(b) || b.startsWith(a));
}

// src/sources/url.ts
import { createHash as createHash3 } from "crypto";
import fs, { existsSync as existsSync6, lstatSync as lstatSync5, mkdirSync as mkdirSync3, mkdtempSync, readFileSync as readFileSync5, readdirSync as readdirSync3, writeFileSync as writeFileSync2 } from "fs";
import { dirname as dirname2, join as join8, resolve as resolvePath3, sep as sep2 } from "path";
import { gunzipSync } from "zlib";
class TarError extends Error {
  name = "TarError";
}
var DEFAULT_TIMEOUT_MS2 = 60000;
var URL_VERSION_FILE = ".skilletor-version";
var URL_CACHE_FORMAT = "format 2";
function urlCacheName(url) {
  return createHash3("sha256").update(url).digest("hex").slice(0, 16);
}

class UrlSource {
  opts;
  constructor(opts) {
    this.opts = opts;
  }
  cacheDir() {
    return join8(this.opts.cacheRoot, urlCacheName(this.opts.url));
  }
  assertScheme() {
    const u = new URL(this.opts.url);
    if (u.protocol === "https:")
      return;
    const localHttp = u.protocol === "http:" && (u.hostname === "127.0.0.1" || u.hostname === "localhost");
    if (this.opts.allowHttp && localHttp)
      return;
    throw new Error(`url source must be https://: ${this.opts.url}`);
  }
  async request(method, headers) {
    const ctrl = new AbortController;
    const timer = setTimeout(() => ctrl.abort(), this.opts.timeoutMs ?? DEFAULT_TIMEOUT_MS2);
    try {
      return await fetch(this.opts.url, { method, headers, signal: ctrl.signal, redirect: "follow" });
    } finally {
      clearTimeout(timer);
    }
  }
  async resolve() {
    this.assertScheme();
    const dir = this.cacheDir();
    try {
      const cached = cacheVersion(dir);
      const etag = cached?.startsWith("etag:") ? cached.slice(5) : undefined;
      const res = await this.request("GET", etag ? { "If-None-Match": etag } : {});
      if (res.status === 304 && etag)
        return { dir, version: cached };
      if (!res.ok)
        throw new Error(`HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      const resEtag = res.headers.get("etag");
      const version = resEtag ? `etag:${resEtag}` : `sha256:${createHash3("sha256").update(body).digest("hex")}`;
      const entries = stripTopLevel(parseTar(gunzipSync(body))).filter((e) => !isReserved(e.name));
      const warning = publishEntries(dir, entries, version);
      return { dir, version, ...warning ? { warning } : {} };
    } catch (err) {
      if (err instanceof TarError) {
        throw new Error(`url source ${this.opts.url} failed: ${err.message}`);
      }
      if (existsSync6(dir)) {
        return {
          dir,
          version: cacheVersion(dir) ?? "unknown",
          warning: `download failed for ${this.opts.url}, using cache (${err.message})`
        };
      }
      throw new Error(`url source ${this.opts.url} failed: ${err.message}`);
    }
  }
  async check(cachedVersion) {
    this.assertScheme();
    const res = await this.request("HEAD", {});
    const etag = res.headers.get("etag");
    if (!etag || !cachedVersion?.startsWith("etag:"))
      return true;
    return etag !== cachedVersion.slice(5);
  }
}
function readString(block, offset, length) {
  const raw = block.subarray(offset, offset + length);
  const end = raw.indexOf(0);
  return raw.toString("utf8", 0, end === -1 ? length : end);
}
function readOctal(block, offset, length) {
  const s = readString(block, offset, length).trim();
  return s ? parseInt(s, 8) : 0;
}
function parseTar(buf) {
  const entries = [];
  let offset = 0;
  let longName;
  let paxPath;
  let ended = false;
  while (offset + 512 <= buf.length) {
    const block = buf.subarray(offset, offset + 512);
    if (block.every((b) => b === 0)) {
      ended = true;
      break;
    }
    const rawName = readString(block, 0, 100);
    const mode = readOctal(block, 100, 8);
    const prefix = readString(block, 345, 155);
    const size = readOctal(block, 124, 12);
    const typeflag = String.fromCharCode(block[156] ?? 0);
    if (!(size >= 0))
      throw new Error(`corrupt tar entry (size): ${rawName}`);
    offset += 512;
    if (offset + Math.ceil(size / 512) * 512 > buf.length)
      throw new Error(`corrupt tar (truncated): ${rawName}`);
    const data = buf.subarray(offset, offset + size);
    offset += Math.ceil(size / 512) * 512;
    if (typeflag === "L") {
      longName = readString(data, 0, data.length).replace(/\0+$/, "");
      continue;
    }
    if (typeflag === "x" || typeflag === "g") {
      paxPath = parsePaxPath(data) ?? paxPath;
      continue;
    }
    if (typeflag === "2" || typeflag === "1") {
      throw new TarError(`unsafe tar entry (symlink/hardlink): ${rawName}`);
    }
    const name = paxPath ?? longName ?? (prefix ? `${prefix}/${rawName}` : rawName);
    longName = undefined;
    paxPath = undefined;
    if (typeflag !== "0" && typeflag !== "\x00" && typeflag !== "5")
      continue;
    assertSafe(name);
    if (typeflag === "5" || name.endsWith("/")) {
      entries.push({ name: name.replace(/\/+$/, ""), type: "dir", data: Buffer.alloc(0), executable: false });
    } else {
      entries.push({ name, type: "file", data, executable: isExecutable(mode) });
    }
  }
  if (!ended)
    throw new Error("corrupt tar (truncated: no end-of-archive marker)");
  return entries;
}
function parsePaxPath(data) {
  for (const line of data.toString("utf8").split(`
`)) {
    const m = /^\d+ path=(.*)$/.exec(line);
    if (m)
      return m[1];
  }
  return;
}
function assertSafe(name) {
  if (name === "" || name.startsWith("/") || name.startsWith("\\") || /^[a-zA-Z]:/.test(name)) {
    throw new TarError(`unsafe tar entry (absolute path): ${name || "<empty>"}`);
  }
  if (name.split("/").some((seg) => seg === "..")) {
    throw new TarError(`unsafe tar entry (path traversal): ${name}`);
  }
}
function stripTopLevel(entries) {
  const tops = new Set(entries.map((e) => e.name.split("/")[0]).filter(Boolean));
  const nested = entries.some((e) => e.name.includes("/"));
  if (tops.size !== 1 || !nested)
    return entries;
  const top = [...tops][0];
  const prefix = `${top}/`;
  return entries.map((e) => ({ ...e, name: e.name === top ? "" : e.name.startsWith(prefix) ? e.name.slice(prefix.length) : e.name })).filter((e) => e.name.length > 0);
}
function cacheVersion(dir) {
  try {
    const [format, version, ...rest] = readFileSync5(join8(dir, URL_VERSION_FILE), "utf8").split(`
`);
    if (format !== URL_CACHE_FORMAT || rest.length > 0)
      return;
    return /^(etag|sha256):[^\r\n]+$/.test(version ?? "") ? version : undefined;
  } catch {
    return;
  }
}
function isReserved(name) {
  return name.split("/").find((seg) => seg !== "" && seg !== ".") === URL_VERSION_FILE;
}
function publishEntries(dir, entries, version) {
  mkdirSync3(dirname2(dir), { recursive: true });
  const staging = mkdtempSync(`${dir}.stage-`);
  let backup;
  let oldMoved = false;
  let published = false;
  const cleanupWarnings = [];
  try {
    writeEntries(staging, entries);
    writeFileSync2(join8(staging, URL_VERSION_FILE), `${URL_CACHE_FORMAT}
${version}`);
    if (existsSync6(dir)) {
      backup = mkdtempSync(`${dir}.backup-`);
      fs.renameSync(dir, join8(backup, "tree"));
      oldMoved = true;
    }
    try {
      fs.renameSync(staging, dir);
    } catch (err) {
      if (oldMoved) {
        try {
          fs.renameSync(join8(backup, "tree"), dir);
          oldMoved = false;
        } catch (restoreError) {
          throw new Error(`cache publication failed (${err.message}); ` + `restoration failed (${restoreError.message}); last good cache remains at ${join8(backup, "tree")}`);
        }
      }
      throw err;
    }
    published = true;
  } finally {
    const obsolete = [staging, ...backup && (!oldMoved || published) ? [backup] : []];
    for (const path of obsolete) {
      try {
        fs.rmSync(path, { recursive: true, force: true });
      } catch (err) {
        cleanupWarnings.push(`cache cleanup failed for ${path} (${err.message})`);
      }
    }
  }
  return cleanupWarnings.length ? cleanupWarnings.join("; ") : undefined;
}
var LEFTOVER = /^([0-9a-f]{16})\.(stage|backup)-[A-Za-z0-9]{6}$/;
function sweepUrlCache(cacheRoot) {
  let names;
  try {
    names = readdirSync3(cacheRoot).sort();
  } catch {
    return;
  }
  for (const name of names) {
    const m = LEFTOVER.exec(name);
    if (!m)
      continue;
    const path = join8(cacheRoot, name);
    try {
      if (m[2] === "backup") {
        const dir = join8(cacheRoot, m[1]);
        const tree = join8(path, "tree");
        if (!existsSync6(dir) && isRealDir(tree))
          fs.renameSync(tree, dir);
      }
      fs.rmSync(path, { recursive: true, force: true });
    } catch {}
  }
}
function isRealDir(path) {
  try {
    return lstatSync5(path).isDirectory();
  } catch {
    return false;
  }
}
function writeEntries(dir, entries) {
  const root = resolvePath3(dir);
  for (const e of entries) {
    const dest = resolvePath3(join8(dir, e.name));
    if (dest !== root && !dest.startsWith(root + sep2)) {
      throw new TarError(`unsafe tar entry (escapes target): ${e.name}`);
    }
    if (e.type === "dir") {
      mkdirSync3(dest, { recursive: true });
    } else {
      mkdirSync3(dirname2(dest), { recursive: true });
      writeFileSync2(dest, e.data, { mode: e.executable ? 511 : 438 });
    }
  }
}

// src/catalog.ts
import { existsSync as existsSync7, lstatSync as lstatSync6, readFileSync as readFileSync6, readdirSync as readdirSync4 } from "fs";
import { basename as basename3, join as join9, posix as posix2, relative } from "path";
class CatalogError extends Error {
  name = "CatalogError";
}
var TYPE_DIRS = [
  { dir: "skills", type: "skill" },
  { dir: "agents", type: "agent" },
  { dir: "rules", type: "rule" }
];
var utf8ByteOrder = (a, b) => Buffer.compare(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
function noSymlink(path) {
  const st = lstatSync6(path);
  if (st.isSymbolicLink()) {
    throw new CatalogError(`symlink not allowed in source: ${path}`);
  }
  return st;
}
function walkFiles(dir, sourceDir) {
  const out = [];
  for (const entry of readdirSync4(dir)) {
    const p = join9(dir, entry);
    const st = noSymlink(p);
    if (st.isDirectory())
      out.push(...walkFiles(p, sourceDir));
    else if (st.isFile())
      out.push(toPosix(relative(sourceDir, p)));
  }
  return out.sort();
}
function frontmatter(raw) {
  const text = (raw.startsWith("\uFEFF") ? raw.slice(1) : raw).replace(/\r\n/g, `
`);
  if (!text.startsWith("---"))
    return {};
  const firstNl = text.indexOf(`
`);
  if (firstNl === -1)
    return {};
  const close = text.indexOf(`
---`, firstNl);
  if (close === -1)
    return {};
  const block = text.slice(firstNl + 1, close);
  const out = {};
  for (const line of block.split(`
`)) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (m)
      out[m[1]] = unquote2(m[2].trim());
  }
  return out;
}
function unquote2(v) {
  if (v.length >= 2 && (v.startsWith('"') && v.endsWith('"') || v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}
function descriptionOf(filePath) {
  return frontmatter(readFileSync6(filePath, "utf8")).description;
}
function skillFile(dir) {
  for (const candidate of ["SKILL.md", "SKILL.md.njk"]) {
    const p = join9(dir, candidate);
    if (existsSync7(p)) {
      noSymlink(p);
      return p;
    }
  }
  return;
}
function skillItem(dir, skillDir, file, files = walkFiles(skillDir, dir)) {
  const have = new Set(files);
  const twice = files.filter((f) => !f.endsWith(".njk") && have.has(`${f}.njk`));
  const item = { type: "skill", name: basename3(skillDir), files, dir: toPosix(relative(dir, skillDir)) };
  if (!twice.includes(toPosix(relative(dir, file))))
    item.description = descriptionOf(file);
  if (twice.length > 0)
    item.error = twice.map((f) => `both ${f} and ${f}.njk exist`).join("; ");
  return item;
}
function itemName(fileName) {
  const m = /^(.+?)\.md(\.njk)?$/.exec(fileName);
  return m ? m[1] : undefined;
}
function listed(xs) {
  return xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}
function inDirs(where, why) {
  return `found in ${where.length} directories${why}: ${listed(where)}`;
}
function bothExist(where, why) {
  return `${where.length === 2 ? "both " : ""}${listed(where)} exist${why}`;
}
function oneName(items, error) {
  const groups = new Map;
  for (const item of items)
    groups.set(nameKey(item.name), [...groups.get(nameKey(item.name)) ?? [], item]);
  const out = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      out.push(group[0]);
      continue;
    }
    const names = [...new Set(group.map((i) => i.name))];
    const where = group.map((i) => i.type === "skill" ? i.dir : i.files[0]).sort();
    const why = names.length > 1 ? ", names equal ignoring case" : "";
    const files = group.flatMap((i) => i.files).sort();
    for (const name of names)
      out.push({ type: group[0].type, name, files: [...files], error: error(where, why) });
  }
  return out;
}
function scan2(dir, paths) {
  if (paths !== undefined)
    return { items: pathSkills(dir, paths), bundles: [], meta: readSourceMeta(dir) };
  const items = [];
  for (const { dir: sub, type } of TYPE_DIRS) {
    const typeDir = join9(dir, sub);
    if (!existsSync7(typeDir))
      continue;
    noSymlink(typeDir);
    const found = [];
    for (const entry of readdirSync4(typeDir).sort(utf8ByteOrder)) {
      const p = join9(typeDir, entry);
      const st = noSymlink(p);
      if (type === "skill") {
        if (!st.isDirectory())
          continue;
        const file = skillFile(p);
        if (!file)
          continue;
        found.push(skillItem(dir, p, file));
      } else {
        if (!st.isFile())
          continue;
        const name = itemName(entry);
        if (name === undefined)
          continue;
        found.push({ type, name, files: [toPosix(relative(dir, p))] });
      }
    }
    items.push(...oneName(found, type === "skill" ? inDirs : bothExist).map((i) => i.error === undefined && type !== "skill" ? { ...i, description: descriptionOf(join9(dir, i.files[0])) } : i));
  }
  items.push(...pluginSkills(dir, items));
  items.push(...claudeItems(dir, items));
  return { items, bundles: scanBundles(dir), meta: readSourceMeta(dir) };
}
function isPlainDir(path) {
  try {
    return lstatSync6(path).isDirectory();
  } catch {
    return false;
  }
}
var LOCAL_PREFIX2 = ".local.";
function claudeItems(dir, found) {
  const out = [];
  const base = join9(dir, ".claude");
  if (!isPlainDir(base))
    return out;
  const known = new Set(found.map((i) => `${i.type}:${nameKey(i.name)}`));
  for (const { dir: sub, type } of TYPE_DIRS) {
    const typeDir = join9(base, sub);
    if (!isPlainDir(typeDir))
      continue;
    let entries;
    try {
      entries = readdirSync4(typeDir).sort();
    } catch {
      continue;
    }
    const here = [];
    for (const entry of entries) {
      let item;
      try {
        item = claudeItem(dir, typeDir, entry, type);
      } catch {
        continue;
      }
      if (!item || known.has(`${type}:${nameKey(item.name)}`) || here.some((i) => i.name === item.name))
        continue;
      here.push(item);
    }
    out.push(...oneName(here, type === "skill" ? inDirs : bothExist));
  }
  return out;
}
function claudeItem(dir, typeDir, entry, type) {
  const p = join9(typeDir, entry);
  const st = noSymlink(p);
  if (type === "skill") {
    if (!st.isDirectory())
      return;
    const file = skillFile(p);
    if (!file)
      return;
    if (isInstalledCopy(p))
      return;
    return skillItem(dir, p, file);
  }
  if (!st.isFile())
    return;
  const name = itemName(entry);
  if (name === undefined || name.startsWith(LOCAL_PREFIX2))
    return;
  return { type, name, description: descriptionOf(p), files: [toPosix(relative(dir, p))], dir: toPosix(relative(dir, typeDir)) };
}
function isInstalledCopy(skillDir) {
  const gitignore = join9(skillDir, ".gitignore");
  try {
    return lstatSync6(gitignore).isFile() && readFileSync6(gitignore, "utf8") === SKILL_GITIGNORE;
  } catch {
    return false;
  }
}
function pluginSkills(dir, found) {
  const pdir = join9(dir, ".claude-plugin");
  const p = join9(pdir, "plugin.json");
  if (!existsSync7(p))
    return [];
  noSymlink(pdir);
  noSymlink(p);
  let parsed;
  try {
    parsed = parseJson(readFileSync6(p, "utf8"));
  } catch (err) {
    throw new CatalogError(`${p}: invalid JSON (${err.message})`);
  }
  if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
    return [];
  const raw = parsed.skills;
  if (raw === undefined)
    return [];
  const paths = typeof raw === "string" ? [raw] : raw;
  if (!Array.isArray(paths) || !paths.every((x) => typeof x === "string")) {
    throw new CatalogError(`${p}: "skills" must be a string or an array of strings`);
  }
  const dirsOf = new Map;
  const known = (name, rel) => dirsOf.set(nameKey(name), [...dirsOf.get(nameKey(name)) ?? [], rel]);
  for (const it of found)
    if (it.type === "skill")
      known(it.name, it.dir ?? posix2.join("skills", it.name));
  const out = [];
  const add = (skillDir, file) => {
    const rel = toPosix(relative(dir, skillDir));
    const name = basename3(skillDir);
    const dirs = dirsOf.get(nameKey(name)) ?? [];
    if (dirs.includes(rel))
      return;
    if (dirs.length > 0) {
      const why = dirs.every((d) => posix2.basename(d) === name) ? "" : ", names equal ignoring case";
      throw new CatalogError(`${p}: skill "${name}" found twice${why}: ${dirs[0]} and ${rel}`);
    }
    known(name, rel);
    out.push(skillItem(dir, skillDir, file));
  };
  for (const entry of paths) {
    const target = innerDir(dir, `${p}: skills path`, entry);
    const file = skillFile(target);
    if (file) {
      add(target, file);
      continue;
    }
    for (const child of readdirSync4(target).sort()) {
      const c = join9(target, child);
      if (!noSymlink(c).isDirectory())
        continue;
      const f = skillFile(c);
      if (f)
        add(c, f);
    }
  }
  return out;
}
function pathSkills(dir, paths) {
  const found = new Map;
  const visit = (cur, named) => {
    const file = skillFile(cur);
    if (file) {
      if (isInstalledCopy(cur))
        return;
      const item = skillItem(dir, cur, file);
      if (!found.has(item.dir))
        found.set(item.dir, item);
      return;
    }
    if (!named && basename3(cur).startsWith("."))
      return;
    for (const entry of readdirSync4(cur).sort()) {
      const p = join9(cur, entry);
      if (isPlainDir(p))
        visit(p, false);
    }
  };
  for (const entry of paths)
    visit(innerDir(dir, '"path"', entry), true);
  return oneName([...found.values()], inDirs).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
}
function innerDir(dir, what, entry) {
  const segments = innerSegments(entry);
  if (segments === "absolute")
    throw new CatalogError(`${what} must not be absolute: ${entry}`);
  if (segments === "dotdot")
    throw new CatalogError(`${what} must not contain "..": ${entry}`);
  if (segments === "root") {
    throw new CatalogError(`${what} must not be the source root: ${JSON.stringify(entry)}`);
  }
  let cur = dir;
  for (const seg of segments) {
    cur = join9(cur, seg);
    if (!existsSync7(cur) && !isDanglingLink(cur)) {
      throw new CatalogError(`${what} does not exist: ${entry}`);
    }
    noSymlink(cur);
  }
  if (!lstatSync6(cur).isDirectory()) {
    throw new CatalogError(`${what} is not a directory: ${entry}`);
  }
  return cur;
}
function isDanglingLink(path) {
  try {
    return lstatSync6(path).isSymbolicLink();
  } catch {
    return false;
  }
}
function scanBundles(dir) {
  const bdir = join9(dir, "bundles");
  if (!existsSync7(bdir))
    return [];
  noSymlink(bdir);
  const byName = new Map;
  for (const entry of readdirSync4(bdir).sort()) {
    const m = /^(.+)\.ya?ml$/.exec(entry);
    if (!m)
      continue;
    const p = join9(bdir, entry);
    if (!noSymlink(p).isFile())
      continue;
    byName.set(m[1], [...byName.get(m[1]) ?? [], toPosix(relative(dir, p))]);
  }
  const out = [];
  for (const [name, files] of byName) {
    if (files.length > 1) {
      out.push({ name, files, error: `both ${files.join(" and ")} exist` });
      continue;
    }
    try {
      out.push({ name, files, def: parseBundle(readFileSync6(join9(dir, files[0]), "utf8")) });
    } catch (err) {
      if (!(err instanceof BundleError))
        throw err;
      out.push({ name, files, error: `${files[0]}: ${err.message}` });
    }
  }
  return out;
}
function readSourceMeta(dir) {
  const p = join9(dir, "skilletor.json");
  if (!existsSync7(p))
    return {};
  noSymlink(p);
  let parsed;
  try {
    parsed = parseJson(readFileSync6(p, "utf8"));
  } catch (err) {
    throw new CatalogError(`${p}: invalid JSON (${err.message})`);
  }
  if (parsed === null || typeof parsed !== "object")
    return {};
  const obj = parsed;
  const meta = {};
  if (typeof obj.description === "string")
    meta.description = obj.description;
  if (obj.vars !== undefined) {
    if (obj.vars === null || typeof obj.vars !== "object" || Array.isArray(obj.vars)) {
      throw new CatalogError(`${p}: "vars" must be an object`);
    }
    meta.vars = obj.vars;
  }
  return meta;
}

// src/render.ts
var import_nunjucks = __toESM(require_nunjucks(), 1);
import { readFileSync as readFileSync7, statSync as statSync3 } from "fs";
import { join as join10, posix as posix3, resolve as resolvePath4, sep as sep3 } from "path";
class RenderError extends Error {
  name = "RenderError";
}
function makeLoader(root, validate) {
  const base = resolvePath4(root);
  return {
    async: false,
    getSource(name) {
      const path = resolvePath4(base, name);
      if (path !== base && !path.startsWith(base + sep3)) {
        throw new RenderError(`template escapes source root: ${name}`);
      }
      let src;
      try {
        src = readFileSync7(path, "utf8");
      } catch {
        return null;
      }
      validate(src, path);
      return { src, path, noCache: true };
    }
  };
}
function makeEnv(sourceDir) {
  let env;
  const loader = makeLoader(sourceDir, (src, path) => {
    new import_nunjucks.default.Template(src, env, path, true);
  });
  env = new import_nunjucks.default.Environment(loader, {
    autoescape: false,
    throwOnUndefined: true
  });
  return env;
}
function build(item, sourceDir, context) {
  const env = makeEnv(sourceDir);
  const contextOf = typeof context === "function" ? context : () => context;
  let templateContext;
  const out = new Map;
  for (const file of item.files) {
    if (file.endsWith(".njk")) {
      templateContext ??= contextOf();
      let rendered;
      try {
        rendered = env.render(file, templateContext);
      } catch (err) {
        if (err instanceof RenderError)
          throw err;
        throw new RenderError(`${file}: ${err.message}`);
      }
      out.set(installPath(item, file.slice(0, -".njk".length)), Buffer.from(rendered, "utf8"));
    } else {
      out.set(installPath(item, file), readFileSync7(join10(sourceDir, file)));
    }
  }
  return out;
}
function executables(item, sourceDir) {
  const out = new Set;
  for (const file of item.files) {
    if (!isExecutable(statSync3(join10(sourceDir, file)).mode))
      continue;
    out.add(installPath(item, file.endsWith(".njk") ? file.slice(0, -".njk".length) : file));
  }
  return out;
}
function installPath(item, file) {
  if (item.dir === undefined)
    return file;
  const into = item.type === "skill" ? posix3.join("skills", item.name) : `${item.type}s`;
  return posix3.join(into, posix3.relative(posix3.join("/", item.dir), posix3.join("/", file)));
}
var FRONTMATTER = /^\s*---[ \t]*\r?\n(?:[\s\S]*?\r?\n)?---[ \t]*(?:\r?\n|$)/;
function rendersEmpty(item, output) {
  const src = item.type === "skill" ? posix3.join(item.dir ?? posix3.join("skills", item.name), "SKILL.md") : posix3.join(item.dir ?? `${item.type}s`, `${item.name}.md`);
  if (!item.files.includes(`${src}.njk`) || item.files.includes(src))
    return false;
  const text = output.get(installPath(item, src))?.toString("utf8");
  if (text === undefined)
    return false;
  return text.replace(FRONTMATTER, "").trim() === "";
}

// src/apply.ts
import { existsSync as existsSync8, lstatSync as lstatSync7, readFileSync as readFileSync9, readdirSync as readdirSync5, rmdirSync, rmSync as rmSync5 } from "fs";
import { dirname as dirname3, join as join11, relative as relative3, resolve as resolvePath5, sep as sep4 } from "path";

// src/lock.ts
import { readFileSync as readFileSync8, rmSync as rmSync4 } from "fs";
class LockError extends Error {
  name = "LockError";
}
function readLock(path) {
  let text;
  try {
    text = readFileSync8(path, "utf8");
  } catch (err) {
    if (err.code === "ENOENT")
      return {};
    throw new LockError(`${path}: cannot read lock (${err.message})`);
  }
  try {
    const value = parseJson(text);
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("expected an object");
    }
    for (const [key, entry] of Object.entries(value)) {
      if (entry === null || typeof entry !== "object" || Array.isArray(entry)) {
        throw new Error(`${key}: expected an object`);
      }
      const record = entry;
      const via = record.via;
      if (via !== undefined && !(Array.isArray(via) && via.every((v) => typeof v === "string"))) {
        throw new Error(`${key}: "via" must be an array of strings`);
      }
      const files = record.files;
      if (!Object.hasOwn(record, "files") || files === null || typeof files !== "object" || Array.isArray(files)) {
        throw new Error(`${key}: "files" must be an object`);
      }
      if (!Object.values(files).every((hash) => typeof hash === "string")) {
        throw new Error(`${key}: "files" values must be strings`);
      }
    }
    return value;
  } catch (err) {
    throw new LockError(`${path}: invalid lock JSON (${err.message})`);
  }
}
function serializeLock(lock) {
  const out = {};
  for (const key of Object.keys(lock).sort()) {
    const entry = lock[key];
    const files = {};
    for (const f of Object.keys(entry.files).sort())
      files[f] = entry.files[f];
    out[key] = { source: entry.source, version: entry.version, files };
    if (entry.skipped)
      out[key].skipped = entry.skipped;
    if (entry.block)
      out[key].block = true;
    if (entry.via?.length)
      out[key].via = [...entry.via];
    if (entry.partial)
      out[key].partial = true;
    if (entry.detached)
      out[key].detached = true;
  }
  return JSON.stringify(out, null, 2) + `
`;
}
function writeLock(path, lock) {
  if (Object.keys(lock).length === 0)
    rmSync4(path, { force: true });
  else
    atomicWrite(path, serializeLock(lock));
}

// src/apply.ts
function holds(edits) {
  return edits.some((e) => e.change !== "added");
}
function heldItem(key, entry, paths, sourceMoved, removal) {
  const h = { key, paths, sourceMoved };
  if (removal)
    h.removal = removal;
  const gone = new Set(paths.filter((e) => e.change === "deleted").map((e) => e.path));
  const files = Object.keys(entry.files);
  if (files.length > 0 && files.every((rel) => gone.has(rel)))
    h.missing = true;
  return h;
}

class ApplyError extends Error {
  name = "ApplyError";
}
var NAME_RE = /^[A-Za-z0-9._-]+$/;
function isValidItemName(name) {
  return NAME_RE.test(name);
}
function apply(plan, opts) {
  const lockPath = join11(resolvePath5(opts.targetDir), "skilletor.lock.json");
  const oldLock = readLock(lockPath);
  const landed = new Map;
  try {
    return applyPlan(plan, opts, lockPath, oldLock, landed);
  } catch (err) {
    if (landed.size > 0)
      writeSalvageLock(lockPath, oldLock, landed);
    throw err;
  }
}
function applyPlan(plan, opts, lockPath, oldLock, landed) {
  const targetDir = resolvePath5(opts.targetDir);
  const newLock = {};
  const res = {
    added: [],
    updated: [],
    removed: [],
    unchanged: [],
    adopted: [],
    skipped: [],
    conflicts: [],
    overwritten: [],
    written: [],
    leftInPlace: [],
    held: []
  };
  const dirsTouched = new Map;
  const rootFor = (key) => resolvePath5(opts.rootOf ? opts.rootOf(key) : targetDir);
  const touched = (root) => {
    let set = dirsTouched.get(root);
    if (!set)
      dirsTouched.set(root, set = new Set);
    return set;
  };
  const planned = new Set(plan.map((i) => i.key));
  const keep = new Set(opts.keep ?? []);
  const keeps = (key) => !opts.force && (opts.keepLocalEdits?.(key) ?? false);
  const detached = (key) => Boolean(oldLock[key]?.detached) && !(opts.reattach?.(key) ?? false);
  const editsOf = (key, entry) => keeps(key) && entry && !entry.skipped && !entry.block && !entry.detached ? localEdits(key, rootFor(key), entry) : [];
  const heldGone = new Map;
  for (const key of Object.keys(oldLock)) {
    if (planned.has(key) || keep.has(key))
      continue;
    const edits = editsOf(key, oldLock[key]);
    if (holds(edits))
      heldGone.set(key, edits);
  }
  const leaving = Object.keys(oldLock).filter((key) => {
    const e = oldLock[key];
    return !planned.has(key) && !keep.has(key) && !heldGone.has(key) && !e.block && !e.skipped && Object.keys(e.files).length > 0;
  });
  for (const it of plan) {
    if (!NAME_RE.test(it.name))
      throw new ApplyError(`invalid item name: ${it.name}`);
    if (detached(it.key)) {
      newLock[it.key] = oldLock[it.key];
      res.unchanged.push(it.key);
      continue;
    }
    if (it.inBlock) {
      recordBlockItem(it, oldLock[it.key], newLock, res);
      continue;
    }
    const root = rootFor(it.key);
    if (it.skipped) {
      const edits = editsOf(it.key, oldLock[it.key]);
      if (holds(edits)) {
        res.held.push(heldItem(it.key, oldLock[it.key], edits, false, "renders-empty"));
        newLock[it.key] = oldLock[it.key];
        continue;
      }
      const files = Object.keys(oldLock[it.key]?.files ?? {});
      removeItemFiles(it.key, root, files, touched(root), res);
      if (files.length > 0)
        res.removed.push(it.key);
      res.skipped.push(it.key);
      newLock[it.key] = withVia({ source: it.source, version: it.version, files: {}, skipped: it.skipped }, it);
      continue;
    }
    const existing = oldLock[it.key]?.skipped || oldLock[it.key]?.detached ? undefined : oldLock[it.key];
    const holders = [existing?.files ?? {}, ...leaving.filter((key) => rootFor(key) === root).map((key) => oldLock[key].files)];
    const lockedHash = (rel) => existing?.files[rel] ?? held(root, rel, holders);
    const owned = (rel) => lockedHash(rel) !== undefined;
    const own = ownPath(it.key);
    const removals = Object.keys(existing?.files ?? {}).filter((rel) => !it.output.has(rel));
    const edits = editsOf(it.key, existing).filter((e) => !renderHas(root, e, it.output));
    if (holds(edits)) {
      res.held.push(heldItem(it.key, existing, edits, !sameAsLock(existing.files, it.output)));
      newLock[it.key] = oldLock[it.key];
      res.unchanged.push(it.key);
      continue;
    }
    const found = [];
    const deleteFirst = [];
    const conflict = (path, notFile, replace) => {
      if (found.some((c) => c.path === path))
        return;
      const c = { key: it.key, path };
      if (replace)
        c.replace = true;
      if (notFile)
        c.notFile = true;
      found.push(c);
      if (replace && !notFile)
        deleteFirst.push(path);
    };
    const claims = new Set(it.claims ?? []);
    for (const rel of new Set([...claims, ...it.output.keys(), ...removals])) {
      const at = inspect(root, rel, own);
      const isOutput = it.output.has(rel);
      if (at.kind === "blocked") {
        if (at.link || !owned(at.path))
          conflict(at.path, false, true);
        else if (!deleteFirst.includes(at.path))
          deleteFirst.push(at.path);
      } else if (!isOutput && !claims.has(rel)) {
        continue;
      } else if (at.kind === "other" && (isOutput || !owned(rel))) {
        conflict(rel, true, false);
      } else if ((at.kind === "file" || at.kind === "link") && !owned(rel)) {
        if (at.kind === "file" && isOutput && it.adoptIdentical && sameFileAs(root, rel, it.output.get(rel), it.executable?.has(rel) ?? false))
          continue;
        if (at.kind === "file" && isOutput && keeps(it.key) && readFileSync9(safeJoin(root, rel)).equals(it.output.get(rel)))
          continue;
        conflict(rel, false, !isOutput);
      }
    }
    const blocking = found.filter((c) => c.notFile || !opts.force);
    if (blocking.length > 0) {
      res.conflicts.push(...blocking);
      if (oldLock[it.key])
        newLock[it.key] = oldLock[it.key];
      res.unchanged.push(it.key);
      continue;
    }
    for (const rel of deleteFirst)
      removeFile(safeJoin(root, rel), touched(root));
    const entryFiles = {};
    let wrote = false;
    let removedFile = false;
    let tookOver = false;
    let adopted = false;
    let raced;
    const land = (rel, hash) => {
      res.written.push({ key: it.key, path: rel });
      let l = landed.get(it.key);
      if (!l)
        landed.set(it.key, l = { item: it, files: {} });
      l.files[rel] = hash;
    };
    for (const [rel, buf] of it.output) {
      const abs = safeJoin(root, rel);
      const desired = hashBuffer(buf);
      const executable = it.executable?.has(rel) ?? false;
      const st = lstatOrUndefined(abs);
      const locked = st ? lockedHash(rel) : existing?.files[rel];
      if (locked !== undefined && existing?.files[rel] === undefined)
        tookOver = true;
      if (st?.isFile()) {
        const diskHash = hashBuffer(readFileSync9(abs));
        if (diskHash === desired && executableMatches(st.mode, executable)) {
          entryFiles[rel] = desired;
          if (locked === undefined) {
            land(rel, desired);
            if (it.adoptIdentical || keeps(it.key))
              adopted = true;
          }
          continue;
        }
        if (keeps(it.key) && diskHash !== desired && diskHash !== locked) {
          raced = { path: rel, change: locked === undefined ? "added" : "modified" };
          break;
        }
        atomicWrite(abs, buf, executable);
        if (locked !== undefined && diskHash !== desired && diskHash !== locked) {
          res.overwritten.push({ key: it.key, path: rel });
        }
      } else {
        atomicWrite(abs, buf, executable);
        if (st && locked !== undefined)
          res.overwritten.push({ key: it.key, path: rel });
      }
      wrote = true;
      entryFiles[rel] = desired;
      land(rel, desired);
    }
    if (raced) {
      const l = landed.get(it.key);
      if (l)
        newLock[it.key] = partialEntry(it, oldLock[it.key], l.files);
      else if (oldLock[it.key])
        newLock[it.key] = oldLock[it.key];
      res.held.push({ key: it.key, paths: [raced], sourceMoved: existing === undefined || !sameAsLock(existing.files, it.output) });
      res.unchanged.push(it.key);
      continue;
    }
    const outputs = [Object.fromEntries([...it.output.keys()].map((rel) => [rel, ""]))];
    const gone = removals.filter((rel) => held(root, rel, outputs) === undefined);
    if (removeItemFiles(it.key, root, gone, touched(root), res))
      removedFile = true;
    if (gone.length < removals.length)
      tookOver = true;
    if (Object.keys(entryFiles).length > 0) {
      newLock[it.key] = withVia({ source: it.source, version: it.version, files: entryFiles }, it);
    }
    if (existing === undefined) {
      if (wrote || tookOver)
        res.added.push(it.key);
      else if (adopted)
        res.adopted.push(it.key);
      else
        res.unchanged.push(it.key);
    } else if (wrote || removedFile || tookOver || existing.partial) {
      res.updated.push(it.key);
    } else if (adopted) {
      res.adopted.push(it.key);
    } else {
      res.unchanged.push(it.key);
    }
  }
  const kept = (root) => Object.entries(newLock).filter(([key, e]) => !e.block && rootFor(key) === root).map(([, e]) => e.files);
  for (const key of Object.keys(oldLock)) {
    if (planned.has(key))
      continue;
    if (keep.has(key)) {
      newLock[key] = oldLock[key];
      continue;
    }
    if (oldLock[key].detached)
      continue;
    const edits = heldGone.get(key);
    if (edits) {
      res.held.push(heldItem(key, oldLock[key], edits, false, "undeclared"));
      newLock[key] = oldLock[key];
      continue;
    }
    if (!oldLock[key].block) {
      const root = rootFor(key);
      const holders = kept(root);
      const files = Object.keys(oldLock[key].files).filter((rel) => held(root, rel, holders) === undefined);
      removeItemFiles(key, root, files, touched(root), res);
    }
    if (!oldLock[key].skipped)
      res.removed.push(key);
  }
  for (const [root, dirs] of dirsTouched)
    pruneEmptyDirs(dirs, root);
  const emptyLeft = Object.keys(newLock).length === 0 && existsSync8(lockPath);
  if (emptyLeft || serializeLock(newLock) !== serializeLock(oldLock)) {
    writeLock(lockPath, newLock);
  }
  return res;
}
function writeSalvageLock(lockPath, oldLock, landed) {
  const lock = { ...oldLock };
  for (const [key, { item, files }] of landed)
    lock[key] = partialEntry(item, oldLock[key], files);
  try {
    writeLock(lockPath, lock);
  } catch {}
}
function partialEntry(item, prev, files) {
  const base = prev?.skipped || prev?.detached ? undefined : prev;
  return withVia({ source: item.source, version: item.version, files: { ...base?.files, ...files }, partial: true }, item);
}
var TRANSIENT_DIRS = new Set([".venv", "venv", "env", ".env", "node_modules", "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".git"]);
var DESKTOP_FILES = new Set([".ds_store", "thumbs.db", "desktop.ini"]);
function localEdits(key, root, entry) {
  root = resolvePath5(root);
  const own = ownPath(key);
  const found = new Map;
  for (const [rel, hash] of Object.entries(entry.files)) {
    const at = inspect(root, rel, own);
    if (entry.partial && at.kind !== "file")
      continue;
    if (at.kind === "absent")
      found.set(rel, "deleted");
    else if (at.kind === "blocked")
      found.set(at.path, "modified");
    else if (at.kind !== "file" || hashBuffer(readFileSync9(safeJoin(root, rel))) !== hash)
      found.set(rel, "modified");
  }
  const walk = (dir) => {
    let names;
    try {
      names = readdirSync5(safeJoin(root, dir));
    } catch {
      return;
    }
    for (const name of names) {
      const rel = `${dir}/${name}`;
      const st = lstatOrUndefined(safeJoin(root, rel));
      if (st?.isDirectory()) {
        if (!TRANSIENT_DIRS.has(name))
          walk(rel);
      } else if (st && entry.files[rel] === undefined && !found.has(rel) && !DESKTOP_FILES.has(name.toLowerCase())) {
        found.set(rel, "added");
      }
    }
  };
  if (lstatOrUndefined(safeJoin(root, own))?.isDirectory())
    walk(own);
  return [...found].map(([path, change]) => ({ path, change })).sort((a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
}
function heldEdits(key, root, entry, output) {
  root = resolvePath5(root);
  return localEdits(key, root, entry).filter((e) => !renderHas(root, e, output));
}
function wouldHold(key, root, entry, output) {
  root = resolvePath5(root);
  if (entry.skipped || entry.block || entry.detached)
    return [];
  const edits = output ? heldEdits(key, root, entry, output) : localEdits(key, root, entry);
  return holds(edits) ? edits : [];
}
function renderVsDisk(key, root, entry, output) {
  root = resolvePath5(root);
  const paths = new Set([...output.keys(), ...Object.keys(entry.files), ...localEdits(key, root, entry).map((e) => e.path)]);
  const out = [];
  for (const path of [...paths].sort((a, b) => a < b ? -1 : a > b ? 1 : 0)) {
    const render = output.get(path);
    let disk;
    try {
      if (inspect(root, path, ownPath(key)).kind === "file")
        disk = readFileSync9(safeJoin(root, path));
    } catch {}
    if (render === undefined && disk === undefined)
      continue;
    if (render !== undefined && disk !== undefined && render.equals(disk))
      continue;
    const pair = { path };
    if (render !== undefined)
      pair.render = render;
    if (disk !== undefined)
      pair.disk = disk;
    out.push(pair);
  }
  return out;
}
function renderHas(root, e, output) {
  const want = output.get(e.path);
  if (e.change === "deleted")
    return want === undefined;
  if (want === undefined)
    return false;
  const st = lstatOrUndefined(safeJoin(root, e.path));
  return st !== undefined && st.isFile() && readFileSync9(safeJoin(root, e.path)).equals(want);
}
function sameAsLock(files, output) {
  if (Object.keys(files).length !== output.size)
    return false;
  for (const [rel, buf] of output)
    if (files[rel] !== hashBuffer(buf))
      return false;
  return true;
}
function recordBlockItem(it, prev, newLock, res) {
  const had = prev !== undefined && !prev.skipped;
  if (it.skipped) {
    if (had)
      res.removed.push(it.key);
    res.skipped.push(it.key);
    newLock[it.key] = withVia({ source: it.source, version: it.version, files: {}, skipped: it.skipped, block: true }, it);
    return;
  }
  const files = {};
  for (const [rel, buf] of it.output)
    files[rel] = hashBuffer(buf);
  newLock[it.key] = withVia({ source: it.source, version: it.version, files, block: true }, it);
  if (!had)
    res.added.push(it.key);
  else if (JSON.stringify(prev.files) !== JSON.stringify(files))
    res.updated.push(it.key);
  else
    res.unchanged.push(it.key);
}
function withVia(entry, it) {
  if (it.via?.length)
    entry.via = [...it.via];
  return entry;
}
function held(root, rel, holders) {
  const k = nameKey(rel);
  for (const files of holders) {
    for (const [other, hash] of Object.entries(files)) {
      if (other !== rel && nameKey(other) === k && sameFile(safeJoin(root, other), safeJoin(root, rel)))
        return hash;
    }
  }
  return;
}
function safeJoin(root, rel) {
  const abs = resolvePath5(join11(root, rel));
  if (abs !== root && !abs.startsWith(root + sep4)) {
    throw new ApplyError(`path escapes target: ${rel}`);
  }
  return abs;
}
function ownPath(key) {
  const colon = key.indexOf(":");
  const slash = key.indexOf("/");
  return colon !== -1 && (slash === -1 || colon < slash) ? key.slice(colon + 1) : key;
}
function sameFileAs(root, rel, buf, executable) {
  const abs = safeJoin(root, rel);
  const st = lstatOrUndefined(abs);
  return st !== undefined && st.isFile() && executableMatches(st.mode, executable) && readFileSync9(abs).equals(buf);
}
function lstatOrUndefined(abs) {
  try {
    return lstatSync7(abs, { throwIfNoEntry: false });
  } catch (err) {
    if (err.code === "ENOTDIR")
      return;
    throw err;
  }
}
function inspect(root, rel, own) {
  const parts = relative3(root, safeJoin(root, rel)).split(sep4);
  const ownParts = own.split("/");
  const under = parts.length > ownParts.length && ownParts.every((p, i) => p === parts[i]);
  const first = under ? ownParts.length - 1 : parts.length - 1;
  for (let i = first;i < parts.length; i++) {
    const st = lstatOrUndefined(join11(root, ...parts.slice(0, i + 1)));
    if (!st)
      return { kind: "absent" };
    if (i < parts.length - 1) {
      if (!st.isDirectory())
        return { kind: "blocked", path: parts.slice(0, i + 1).join("/"), link: st.isSymbolicLink() };
    } else if (st.isSymbolicLink()) {
      return { kind: "link" };
    } else {
      return { kind: st.isFile() ? "file" : "other" };
    }
  }
  return { kind: "absent" };
}
function removeItemFiles(key, root, files, dirsTouched, res) {
  const own = ownPath(key);
  let removed = false;
  for (const rel of files) {
    const at = inspect(root, rel, own);
    if (at.kind === "blocked") {
      if (at.link && !res.leftInPlace.some((l) => l.key === key && l.path === at.path)) {
        res.leftInPlace.push({ key, path: at.path });
      }
    } else if (at.kind === "file" || at.kind === "link") {
      removeFile(safeJoin(root, rel), dirsTouched);
      removed = true;
    }
  }
  return removed;
}
function removeFile(abs, dirsTouched) {
  const st = lstatOrUndefined(abs);
  if (st && !st.isDirectory()) {
    rmSync5(abs, { force: true });
    dirsTouched.add(dirname3(abs));
  }
}
function pruneEmptyDirs(dirs, root) {
  const sorted = [...dirs].sort((a, b) => b.length - a.length);
  for (let dir of sorted) {
    while (dir !== root && dir.startsWith(root + sep4)) {
      const st = lstatOrUndefined(dir);
      if (!st?.isDirectory() || readdirSync5(dir).length > 0)
        break;
      rmdirSync(dir);
      dir = dirname3(dir);
    }
  }
}

// src/unidiff.ts
var CONTEXT = 3;
function split(text) {
  if (text === "")
    return { lines: [], last: true };
  const lines = text.split(`
`);
  const last = lines.at(-1) === "";
  if (last)
    lines.pop();
  return { lines, last };
}
var MAX_STEPS = 2000;
function editScript(a, b) {
  let head = 0;
  while (head < a.length && head < b.length && a[head] === b[head])
    head++;
  let endA = a.length;
  let endB = b.length;
  while (endA > head && endB > head && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const ops = [];
  for (let i = 0;i < head; i++)
    ops.push({ kind: " ", line: a[i], a: i, b: i });
  for (const op of search(a.slice(head, endA), b.slice(head, endB)))
    ops.push({ ...op, a: op.a + head, b: op.b + head });
  for (let i = 0;endA + i < a.length; i++)
    ops.push({ kind: " ", line: a[endA + i], a: endA + i, b: endB + i });
  return ops;
}
function replaceAll(a, b) {
  return [
    ...a.map((line, i) => ({ kind: "-", line, a: i, b: 0 })),
    ...b.map((line, i) => ({ kind: "+", line, a: a.length, b: i }))
  ];
}
function search(a, b) {
  const n = a.length;
  const m = b.length;
  if (n === 0 || m === 0)
    return replaceAll(a, b);
  const max = Math.min(n + m, MAX_STEPS);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  const trace = [];
  let found = false;
  for (let d = 0;d <= max && !found; d++) {
    trace.push(v.slice(offset - d - 1, offset + d + 2));
    for (let k = -d;k <= d; k += 2) {
      let x = k === -d || k !== d && v[offset + k - 1] < v[offset + k + 1] ? v[offset + k + 1] : v[offset + k - 1] + 1;
      let y = x - k;
      while (x < n && y < m && a[x] === b[y]) {
        x++;
        y++;
      }
      v[offset + k] = x;
      if (x >= n && y >= m) {
        found = true;
        break;
      }
    }
  }
  if (!found)
    return replaceAll(a, b);
  const ops = [];
  let x = n;
  let y = m;
  for (let d = trace.length - 1;d >= 0 && (x > 0 || y > 0); d--) {
    const t = trace[d];
    const mid = d + 1;
    const k = x - y;
    const prevK = k === -d || k !== d && t[mid + k - 1] < t[mid + k + 1] ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : t[mid + prevK];
    const prevY = prevX - prevK;
    while (x > prevX && y > prevY) {
      x--;
      y--;
      ops.push({ kind: " ", line: a[x], a: x, b: y });
    }
    if (d === 0)
      break;
    if (x === prevX)
      ops.push({ kind: "+", line: b[--y], a: x, b: y });
    else
      ops.push({ kind: "-", line: a[--x], a: x, b: y });
  }
  while (x > 0 && y > 0) {
    x--;
    y--;
    ops.push({ kind: " ", line: a[x], a: x, b: y });
  }
  return ops.reverse();
}
function range(start, count) {
  if (count === 0)
    return `${start},0`;
  return count === 1 ? `${start + 1}` : `${start + 1},${count}`;
}
function unifiedDiff(a, b, from, to) {
  if (a === b)
    return "";
  const A = split(a);
  const B = split(b);
  const ops = editScript(A.lines, B.lines);
  const lastA = A.lines.length - 1;
  const lastB = B.lines.length - 1;
  const script = [];
  for (const op of ops) {
    if (op.kind === " " && (op.a !== lastA || A.last) !== (op.b !== lastB || B.last)) {
      script.push({ ...op, kind: "-" }, { ...op, kind: "+" });
    } else {
      script.push(op);
    }
  }
  for (let i = 0;i < script.length; ) {
    let j = i;
    while (j < script.length && script[j].kind !== " ")
      j++;
    const run = script.slice(i, j);
    for (const kind of ["-", "+"])
      for (const op of run)
        if (op.kind === kind)
          script[i++] = op;
    i = j + 1;
  }
  const out = [`--- ${from}`, `+++ ${to}`];
  let i = 0;
  while (i < script.length) {
    if (script[i].kind === " ") {
      i++;
      continue;
    }
    let start = i;
    while (start > 0 && i - start < CONTEXT && script[start - 1].kind === " ")
      start--;
    let end = i;
    for (;; ) {
      while (end < script.length && script[end].kind !== " ")
        end++;
      let kept = 0;
      while (end + kept < script.length && script[end + kept].kind === " ")
        kept++;
      if (end + kept < script.length && kept <= 2 * CONTEXT) {
        end += kept;
        continue;
      }
      end += Math.min(kept, CONTEXT);
      break;
    }
    const hunk = script.slice(start, end);
    const first = hunk.reduce((min, op) => ({ a: Math.min(min.a, op.a), b: Math.min(min.b, op.b) }), { a: Infinity, b: Infinity });
    const aCount = hunk.filter((op) => op.kind !== "+").length;
    const bCount = hunk.filter((op) => op.kind !== "-").length;
    out.push(`@@ -${range(first.a, aCount)} +${range(first.b, bCount)} @@`);
    for (const op of hunk) {
      out.push(op.kind + op.line);
      const noNewline = op.kind !== "+" && !A.last && op.a === lastA || op.kind !== "-" && !B.last && op.b === lastB;
      if (noNewline)
        out.push("\\ No newline at end of file");
    }
    i = end;
  }
  return out.join(`
`) + `
`;
}

// src/state.ts
import { randomBytes } from "crypto";
import fs2, {
  existsSync as existsSync9,
  lstatSync as lstatSync8,
  mkdirSync as mkdirSync4,
  readdirSync as readdirSync6,
  renameSync as renameSync2,
  rmdirSync as rmdirSync2,
  rmSync as rmSync6,
  statSync as statSync4,
  utimesSync,
  writeFileSync as writeFileSync3
} from "fs";
import { constants, hostname } from "os";
import { dirname as dirname4, isAbsolute as isAbsolute2, join as join12 } from "path";
class SyncLockTimeoutError extends Error {
  name = "SyncLockTimeoutError";
}
var delay = (ms) => new Promise((r) => setTimeout(r, ms));
var errCode = (err) => err.code;
var SESSION_CWDS = 256;
var LOCK = "sync.lock";
var LEFTOVER2 = `${LOCK}.`;
var STOPS2 = ["SIGTERM", "SIGINT", "SIGHUP"];
var held2 = new Set;
var listening = new Map;
function setOwn3(record, key, value) {
  Object.defineProperty(record, key, { value, writable: true, enumerable: true, configurable: true });
}
function projectStateKey(key) {
  return process.platform === "win32" && isAbsolute2(key) ? realOrResolved(key) : key;
}
function dropGoneScopes(all, keep, dirOf = dirname4) {
  let dropped = false;
  for (const key of Object.keys(all)) {
    if (key === keep || isAbsolute2(key) && existsSync9(dirOf(key)))
      continue;
    delete all[key];
    dropped = true;
  }
  return dropped;
}

class State {
  root;
  readOnce;
  view = new Map;
  constructor(root, opts = {}) {
    this.root = root;
    this.readOnce = opts.readOnce ?? false;
    mkdirSync4(root, { recursive: true });
  }
  path(name) {
    return join12(this.root, name);
  }
  readJson(name) {
    const seen = this.view.get(name);
    if (seen)
      return seen;
    let value = {};
    try {
      const parsed = JSON.parse(fs2.readFileSync(this.path(name), "utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed))
        value = parsed;
    } catch {}
    if (this.readOnce)
      this.view.set(name, value);
    return value;
  }
  writeJson(name, value) {
    this.view.delete(name);
    atomicWrite(this.path(name), JSON.stringify(value, null, 2) + `
`);
  }
  trust(name, backend) {
    const trust = this.readJson("trust.json");
    trust[name] = { kind: backend.kind, address: backend.address };
    this.writeJson("trust.json", trust);
  }
  isTrusted(name, backend) {
    if (backend.origin === "user")
      return true;
    const entry = this.readJson("trust.json")[name];
    if (typeof entry === "string")
      return backend.kind !== "local" && entry === backend.address;
    if (entry === null || typeof entry !== "object")
      return false;
    const e = entry;
    return e.kind === backend.kind && e.address === backend.address;
  }
  isDue(scopeKey, intervalSeconds) {
    scopeKey = projectStateKey(scopeKey);
    const last = this.readJson("last-check.json")[scopeKey];
    if (typeof last !== "number")
      return true;
    return Date.now() - last >= intervalSeconds * 1000;
  }
  markChecked(scopeKey) {
    scopeKey = projectStateKey(scopeKey);
    const checks = this.readJson("last-check.json");
    dropGoneScopes(checks, scopeKey, (dir) => dir);
    checks[scopeKey] = Date.now();
    this.writeJson("last-check.json", checks);
  }
  clearChecked(scopeKey) {
    scopeKey = projectStateKey(scopeKey);
    const checks = this.readJson("last-check.json");
    if (!(scopeKey in checks))
      return;
    delete checks[scopeKey];
    this.writeJson("last-check.json", checks);
  }
  unreached(scopeKey) {
    const ids = this.readJson("unreached.json")[scopeKey];
    return Array.isArray(ids) ? ids.filter((id) => typeof id === "string") : [];
  }
  putUnreached(scopeKey, ids) {
    const all = this.readJson("unreached.json");
    const next = [...new Set(ids)].sort();
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? []) === JSON.stringify(next))
      return;
    if (next.length > 0)
      all[scopeKey] = next;
    else
      delete all[scopeKey];
    this.writeJson("unreached.json", all);
  }
  sourcesRead(scopeKey) {
    const record = this.readJson("sources-read.json")[scopeKey];
    const out = {};
    if (record === null || typeof record !== "object" || Array.isArray(record))
      return out;
    for (const [name, value] of Object.entries(record)) {
      if (value === null || typeof value !== "object")
        continue;
      const v = value;
      if (v.kind !== "git" && v.kind !== "url" && v.kind !== "local" || typeof v.address !== "string" || typeof v.version !== "string" || v.ref !== undefined && typeof v.ref !== "string" || v.path !== undefined && !(Array.isArray(v.path) && v.path.every((x) => typeof x === "string")))
        continue;
      out[name] = { kind: v.kind, address: v.address, version: v.version };
      if (typeof v.ref === "string")
        out[name].ref = v.ref;
      if (v.path !== undefined)
        out[name].path = v.path;
    }
    return out;
  }
  putSourcesRead(scopeKey, record) {
    const all = this.readJson("sources-read.json");
    const next = {};
    for (const name of Object.keys(record).sort()) {
      const r = record[name];
      next[name] = { kind: r.kind, address: r.address, version: r.version };
      if (r.ref !== undefined)
        next[name].ref = r.ref;
      if (r.path !== undefined)
        next[name].path = r.path;
    }
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? {}) === JSON.stringify(next))
      return;
    if (Object.keys(next).length > 0)
      all[scopeKey] = next;
    else
      delete all[scopeKey];
    this.writeJson("sources-read.json", all);
  }
  renderInputs(scopeKey) {
    const hash = this.readJson("render-inputs.json")[scopeKey];
    return typeof hash === "string" ? hash : undefined;
  }
  putRenderInputs(scopeKey, hash) {
    const all = this.readJson("render-inputs.json");
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && all[scopeKey] === hash)
      return;
    if (hash === undefined)
      delete all[scopeKey];
    else
      all[scopeKey] = hash;
    this.writeJson("render-inputs.json", all);
  }
  held(scopeKey) {
    const record = this.readJson("held.json")[scopeKey];
    const out = {};
    if (record === null || typeof record !== "object" || Array.isArray(record))
      return out;
    for (const [key, mark] of Object.entries(record))
      if (typeof mark === "string")
        setOwn3(out, key, mark);
    return out;
  }
  putHeld(scopeKey, marks) {
    const all = this.readJson("held.json");
    const next = {};
    for (const key of Object.keys(marks).sort())
      setOwn3(next, key, marks[key]);
    const dropped = dropGoneScopes(all, scopeKey);
    if (!dropped && JSON.stringify(all[scopeKey] ?? {}) === JSON.stringify(next))
      return;
    if (Object.keys(next).length > 0)
      setOwn3(all, scopeKey, next);
    else
      delete all[scopeKey];
    this.writeJson("held.json", all);
  }
  hermesHome() {
    const home = this.readJson("hermes-home.json").home;
    return typeof home === "string" && home !== "" ? home : undefined;
  }
  putHermesHome(home) {
    if (this.hermesHome() === home)
      return;
    this.view.delete("hermes-home.json");
    if (home === undefined)
      rmSync6(this.path("hermes-home.json"), { force: true });
    else
      this.writeJson("hermes-home.json", { home });
  }
  putPendingReport(projectKey, report) {
    projectKey = projectStateKey(projectKey);
    const pending = this.readJson("pending-report.json");
    dropGoneScopes(pending, projectKey, (dir) => dir);
    setOwn3(pending, projectKey, report);
    this.writeJson("pending-report.json", pending);
  }
  takePendingReport(projectKey) {
    projectKey = projectStateKey(projectKey);
    const pending = this.readJson("pending-report.json");
    if (!Object.hasOwn(pending, projectKey))
      return;
    const report = pending[projectKey];
    delete pending[projectKey];
    this.writeJson("pending-report.json", pending);
    return report;
  }
  sessionCwd(sessionId) {
    const all = this.readJson("session-cwd.json");
    const entry = Object.hasOwn(all, sessionId) ? all[sessionId] : undefined;
    const cwd = entry !== null && typeof entry === "object" ? entry.cwd : undefined;
    return typeof cwd === "string" ? cwd : undefined;
  }
  putSessionCwd(sessionId, cwd) {
    if (this.sessionCwd(sessionId) === cwd)
      return;
    const all = this.readJson("session-cwd.json");
    const at = (id) => {
      const entry = all[id];
      const t = entry !== null && typeof entry === "object" ? entry.at : undefined;
      return typeof t === "number" ? t : 0;
    };
    const others = Object.keys(all).filter((id) => id !== sessionId).sort((a, b) => at(b) - at(a));
    for (const id of others.slice(SESSION_CWDS - 1))
      delete all[id];
    setOwn3(all, sessionId, { cwd, at: Date.now() });
    this.writeJson("session-cwd.json", all);
  }
  async withLock(fn, opts = {}) {
    const timeoutMs = opts.timeoutMs ?? 5000;
    const staleMs = opts.staleMs ?? 300000;
    const refreshMs = Math.max(1, opts.refreshMs ?? Math.min(1e4, Math.floor(staleMs / 3)));
    const graceMs = opts.graceMs ?? 2000;
    const pollMs = opts.pollMs ?? 25;
    const lockDir = this.path(LOCK);
    const ownerFile = join12(lockDir, "owner.json");
    const token = randomBytes(8).toString("hex");
    const deadline = Date.now() + timeoutMs;
    const unhold = releaseOnStop(() => this.release(lockDir, ownerFile, token));
    try {
      for (;; ) {
        if (acquire(lockDir, ownerFile, token, refreshMs, opts.afterMkdir))
          break;
        const stale = judge(lockDir, ownerFile, staleMs, graceMs);
        if (stale) {
          if (opts.beforeBreak)
            await opts.beforeBreak();
          if (this.breakLock(lockDir, ownerFile, stale))
            continue;
        }
        if (Date.now() >= deadline) {
          throw new SyncLockTimeoutError(`timed out acquiring sync lock at ${lockDir}`);
        }
        await delay(pollMs);
      }
      this.view.clear();
      const heartbeat = setInterval(() => touch(ownerFile), refreshMs);
      heartbeat.unref();
      try {
        this.sweepLeftovers(staleMs);
        return await fn();
      } finally {
        clearInterval(heartbeat);
        this.release(lockDir, ownerFile, token);
        this.view.clear();
      }
    } finally {
      unhold();
    }
  }
  breakLock(lockDir, ownerFile, stale) {
    if (stale.ownerless) {
      try {
        rmdirSync2(lockDir);
        return true;
      } catch (err) {
        if (errCode(err) === "ENOENT")
          return true;
        if (existsSync9(ownerFile))
          return false;
      }
    }
    const tomb = this.path(`${LEFTOVER2}broken-${stale.ino}-${Math.floor(stale.mtimeMs)}`);
    touch(lockDir);
    try {
      renameSync2(lockDir, tomb);
      return true;
    } catch (err) {
      const code = errCode(err);
      if (code === "ENOENT")
        return true;
      if (code === "ENOTEMPTY" || code === "EEXIST")
        return false;
      if (code === "EPERM" && process.platform === "win32")
        return false;
      throw err;
    }
  }
  release(lockDir, ownerFile, token) {
    try {
      if (JSON.parse(fs2.readFileSync(ownerFile, "utf8")).token !== token)
        return;
    } catch {
      return;
    }
    const gone = this.path(`${LEFTOVER2}released-${token}`);
    try {
      renameSync2(lockDir, gone);
    } catch {
      return;
    }
    try {
      rmSync6(gone, { recursive: true, force: true });
    } catch {}
  }
  sweepLeftovers(staleMs) {
    let names;
    try {
      names = readdirSync6(this.root);
    } catch {
      return;
    }
    for (const name of names) {
      if (!name.startsWith(LEFTOVER2))
        continue;
      const p = this.path(name);
      try {
        if (Date.now() - lstatSync8(p).mtimeMs > staleMs)
          rmSync6(p, { recursive: true, force: true });
      } catch {}
    }
  }
}
function acquire(lockDir, ownerFile, token, refreshMs, afterMkdir) {
  try {
    mkdirSync4(lockDir);
  } catch (err) {
    if (errCode(err) === "EEXIST")
      return false;
    throw err;
  }
  afterMkdir?.();
  const record = { pid: process.pid, host: hostname(), token, at: Date.now(), refreshMs };
  try {
    writeFileSync3(ownerFile, JSON.stringify(record), { flag: "wx" });
  } catch (err) {
    const code = errCode(err);
    if (code === "EEXIST" || code === "ENOENT")
      return false;
    try {
      rmSync6(ownerFile, { force: true });
      rmdirSync2(lockDir);
    } catch {}
    throw err;
  }
  touch(ownerFile);
  return true;
}
function releaseOnStop(release) {
  held2.add(release);
  if (held2.size === 1 && process.platform !== "win32") {
    for (const signal of STOPS2) {
      if (process.listenerCount(signal) > 0)
        continue;
      const listener = () => stopped(signal);
      listening.set(signal, listener);
      process.on(signal, listener);
    }
  }
  return () => {
    held2.delete(release);
    if (held2.size === 0)
      unlisten();
  };
}
function unlisten() {
  for (const [signal, listener] of listening)
    process.removeListener(signal, listener);
  listening.clear();
}
function stopped(signal) {
  for (const release of held2)
    release();
  held2.clear();
  unlisten();
  process.kill(process.pid, signal);
  process.exit(128 + constants.signals[signal]);
}
function judge(lockDir, ownerFile, staleMs, graceMs) {
  let owner;
  try {
    owner = statSync4(ownerFile);
  } catch {
    let dir;
    try {
      dir = statSync4(lockDir);
    } catch {
      return;
    }
    if (Date.now() - dir.mtimeMs <= graceMs)
      return;
    return { ownerless: true, ino: dir.ino, mtimeMs: dir.mtimeMs };
  }
  const age = Date.now() - owner.mtimeMs;
  if (age <= staleMs && !deadOwner(ownerFile, age))
    return;
  return { ownerless: false, ino: owner.ino, mtimeMs: owner.mtimeMs };
}
function deadOwner(ownerFile, age) {
  let record;
  try {
    record = JSON.parse(fs2.readFileSync(ownerFile, "utf8"));
  } catch {
    return false;
  }
  if (record === null || typeof record !== "object")
    return false;
  const { pid, host, refreshMs } = record;
  if (host !== hostname() || typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0)
    return false;
  if (typeof refreshMs !== "number" || !(refreshMs > 0) || age <= 2 * refreshMs)
    return false;
  try {
    process.kill(pid, 0);
    return false;
  } catch (err) {
    return errCode(err) === "ESRCH";
  }
}
function touch(path) {
  try {
    const now = new Date;
    utimesSync(path, now, now);
  } catch {}
}

// src/agent-skills.ts
import { existsSync as existsSync10, readdirSync as readdirSync7, readFileSync as readFileSync10 } from "fs";
import { join as join13 } from "path";
function declaredSkills(text) {
  let data;
  try {
    data = splitFrontmatter(text).data;
  } catch {
    return;
  }
  const skills = data.skills;
  return Array.isArray(skills) ? skills.filter((s) => typeof s === "string" && s !== "") : [];
}
function skillRoots(scope, r) {
  const project = scope === "project" && r.projectDir ? r.projectDir : undefined;
  const claudeDir = claudeConfigDirOf(r.home, r.claudeConfigDir);
  const user = join13(claudeDir, "skills");
  return [...project ? [join13(project, ".claude", "skills")] : [], user, ...pluginCacheRoots(claudeDir)];
}
function pluginCacheRoots(claudeDir) {
  const cache = join13(claudeDir, "plugins", "cache");
  const out = [];
  for (const a of subdirs(cache)) {
    out.push(join13(cache, a, "skills"));
    for (const b of subdirs(join13(cache, a)))
      out.push(join13(cache, a, b, "skills"));
  }
  return out;
}
function subdirs(dir) {
  try {
    return readdirSync7(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
  } catch {
    return [];
  }
}
function missingSkills(file, roots) {
  let text;
  try {
    text = readFileSync10(file, "utf8");
  } catch {
    return;
  }
  const declared = declaredSkills(text);
  if (declared === undefined)
    return;
  const missing = [];
  for (const name of declared) {
    if (name.includes(":") || missing.includes(name))
      continue;
    const segment = !/[\\/]/.test(name) && name !== "." && name !== "..";
    if (!segment || !roots.some((root) => existsSync10(join13(root, name, "SKILL.md"))))
      missing.push(name);
  }
  return missing;
}
function skillsWarning(name, harness, missing) {
  return `agent ${name} (${harness}): skills not installed: ${missing.join(", ")} \u2014 ` + "install them, or ship the agent and its skills together as a bundle";
}

// src/claudesettings.ts
import { lstatSync as lstatSync9, readFileSync as readFileSync11 } from "fs";
import { join as join14 } from "path";
var OFFICIAL_MARKETPLACE = "claude-plugins-official";
var PLUGIN = "skilletor";
function isObject(v) {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}
function readObject(path) {
  try {
    const v = JSON.parse(readFileSync11(path, "utf8"));
    return isObject(v) ? v : undefined;
  } catch {
    return;
  }
}
function pluginKey2(key) {
  const at = key.lastIndexOf("@");
  if (at <= 0 || at === key.length - 1)
    return;
  return { name: key.slice(0, at), marketplace: key.slice(at + 1) };
}
function skilletorInstalls(claudeDir) {
  const file = readObject(join14(claudeDir, "plugins", "installed_plugins.json"));
  const plugins = file?.plugins;
  if (!isObject(plugins))
    return [];
  const out = [];
  for (const [key, value] of Object.entries(plugins)) {
    const k = pluginKey2(key);
    if (k?.name !== PLUGIN)
      continue;
    for (const e of Array.isArray(value) ? value : [value]) {
      if (!isObject(e))
        continue;
      const str = (x) => typeof x === "string" ? x : undefined;
      out.push({ marketplace: k.marketplace, scope: str(e.scope), installPath: str(e.installPath), projectPath: str(e.projectPath) });
    }
  }
  return out;
}
function skilletorMarketplace(claudeDir, projectDir, pluginRoot) {
  const installs = skilletorInstalls(claudeDir);
  const unique = (xs) => [...new Set(xs.map((x) => x.marketplace))];
  if (pluginRoot) {
    const running = unique(installs.filter((i) => i.installPath !== undefined && samePath(i.installPath, pluginRoot)));
    if (running.length === 1)
      return { name: running[0] };
  }
  const here = unique(installs.filter((i) => i.scope === "user" || i.projectPath !== undefined && samePath(i.projectPath, projectDir)));
  if (here.length === 1)
    return { name: here[0] };
  return here.length > 1 ? { ambiguous: here.sort() } : {};
}
function isRemoteGit(url) {
  return /^(https?|ssh|git):\/\//i.test(url) || /^[\w.-]+@[\w.-]+:(?!\/\/)/.test(url);
}
function notDeclarable(source) {
  if (!isObject(source))
    return "no readable source";
  const kind = typeof source.source === "string" ? source.source : "unknown";
  if (kind === "github" && typeof source.repo === "string" && source.repo)
    return;
  if (kind === "git" && typeof source.url === "string" && isRemoteGit(source.url))
    return;
  if (kind === "url" && typeof source.url === "string" && /^https?:\/\//i.test(source.url))
    return;
  if (kind === "git")
    return "a git source on a local path";
  return `a ${kind} source`;
}
function layoutOf(text) {
  const m = /^([ \t]+)"/m.exec(text);
  const indent = m && m[1].length <= 10 ? m[1] : "  ";
  return { indent, eol: text.includes(`\r
`) ? `\r
` : `
`, final: /\n$/.test(text) };
}
function planClaudeSettings(a) {
  const plan = { enabled: [], declared: [], warnings: [] };
  const leave = (why) => {
    plan.warnings.push(`${a.label} ${why}; plugin requirement not written`);
    return plan;
  };
  let text;
  try {
    const st = lstatSync9(a.file);
    if (st.isSymbolicLink())
      return leave("is a symbolic link");
    if (!st.isFile())
      return leave("is not a file");
    text = readFileSync11(a.file, "utf8");
  } catch (err) {
    if (err.code !== "ENOENT")
      return leave(`cannot be read (${err.message})`);
  }
  let settings = {};
  if (text !== undefined) {
    let parsed;
    try {
      parsed = parseJson(text);
    } catch (err) {
      return leave(`is not valid JSON (${err.message})`);
    }
    if (!isObject(parsed))
      return leave("is not a JSON object");
    settings = parsed;
  }
  for (const key of ["enabledPlugins", "extraKnownMarketplaces"]) {
    if (settings[key] !== undefined && !isObject(settings[key]))
      return leave(`has an "${key}" that is not an object`);
  }
  const enabled = settings.enabledPlugins ?? {};
  const declared = settings.extraKnownMarketplaces ?? {};
  const known = readObject(join14(a.claudeDir, "plugins", "known_marketplaces.json")) ?? {};
  const sourceOf = (m) => isObject(known[m]) ? known[m].source : undefined;
  const NEEDS = "a committed file takes a github, git or url source";
  if (!Object.keys(enabled).some((k) => pluginKey2(k)?.name === PLUGIN)) {
    const own = skilletorMarketplace(a.claudeDir, a.projectDir, a.pluginRoot);
    if (own.ambiguous) {
      plan.warnings.push(`skilletor is installed from several marketplaces (${own.ambiguous.join(", ")}); ` + `${a.label} does not get it \u2013 enable the one teammates should use`);
    } else if (own.name !== undefined) {
      const why = own.name === OFFICIAL_MARKETPLACE || Object.hasOwn(declared, own.name) ? undefined : known[own.name] === undefined ? "no entry in Claude Code's known marketplaces" : notDeclarable(sourceOf(own.name));
      if (why)
        plan.warnings.push(`skilletor's marketplace "${own.name}" has ${why} on this machine; ${a.label} does not get skilletor@${own.name} (${NEEDS})`);
      else
        plan.enabled.push(`${PLUGIN}@${own.name}`);
    }
  }
  const additions = [];
  const wanted = [...Object.entries(enabled).filter(([, on]) => on !== false).map(([k]) => k), ...plan.enabled];
  const seen = new Set;
  for (const key of wanted) {
    const m = pluginKey2(key)?.marketplace;
    if (m === undefined || seen.has(m))
      continue;
    seen.add(m);
    if (m === OFFICIAL_MARKETPLACE || Object.hasOwn(declared, m))
      continue;
    const users = wanted.filter((k) => pluginKey2(k)?.marketplace === m).join(", ");
    if (known[m] === undefined) {
      plan.warnings.push(`marketplace "${m}" (${users}) is not known to Claude Code on this machine; not declared in ${a.label}`);
      continue;
    }
    const why = notDeclarable(sourceOf(m));
    if (why) {
      plan.warnings.push(`marketplace "${m}" (${users}) has ${why} on this machine; not declared in ${a.label} (${NEEDS})`);
      continue;
    }
    additions.push([m, { source: structuredClone(sourceOf(m)) }]);
    plan.declared.push(m);
  }
  if (plan.enabled.length === 0 && additions.length === 0)
    return plan;
  const next = { ...settings };
  if (plan.enabled.length)
    next.enabledPlugins = { ...enabled, ...Object.fromEntries(plan.enabled.map((k) => [k, true])) };
  if (additions.length)
    next.extraKnownMarketplaces = { ...declared, ...Object.fromEntries(additions) };
  const { indent, eol, final } = text === undefined ? { indent: "  ", eol: `
`, final: true } : layoutOf(text);
  const body = JSON.stringify(next, null, indent);
  plan.next = (eol === `
` ? body : body.split(`
`).join(eol)) + (final ? eol : "");
  return plan;
}

// src/report.ts
var ACTIVATION = {
  skill: "active now",
  agent: "active after /reload-plugins or restart",
  rule: "active after /reload-plugins or restart"
};
var UPDATED_SKILL_ACTIVATION = "active from the next session";
var CODEX_ACTIVATION = "active from the next Codex session";
var HERMES_ACTIVATION = "active from the next Hermes session";
var HARNESS_ACTIVATION = { codex: CODEX_ACTIVATION, hermes: HERMES_ACTIVATION };
var PLUGIN_ACTIVATION = "a file of the plugin: commit it";
var ADOPTED = "adopted: already on disk as rendered";
function activationOf(it, updated) {
  if (isPluginKey(it.key))
    return PLUGIN_ACTIVATION;
  const harness = parseLockKey(it.key).harness;
  return (harness && HARNESS_ACTIVATION[harness]) ?? (updated && it.type === "skill" ? UPDATED_SKILL_ACTIVATION : ACTIVATION[it.type]);
}
var UNSAFE = /(?!\t)[\p{Cc}\p{Bidi_Control}\p{Cs}\u200B\u2028\u2029\u2060\uFEFF]/gu;
function displaySafe(line) {
  return line.replace(UNSAFE, (c) => c < " " ? JSON.stringify(c).slice(1, -1) : `\\u${c.codePointAt(0).toString(16).padStart(4, "0")}`);
}
function backendLabel(b) {
  return `${b.kind} ${b.url}`;
}
function conflictHint(c) {
  if (c.notFile)
    return "is not a file (move or remove it yourself; --force leaves it)";
  return `already exists (use --force to ${c.replace ? "replace it" : "overwrite it with the render"})`;
}
function emptyScopeReport(scope) {
  return {
    scope,
    added: [],
    updated: [],
    removed: [],
    unchanged: [],
    skipped: [],
    conflicts: [],
    overwritten: [],
    warnings: [],
    trustRequests: []
  };
}
function keyToTypeName(key) {
  const { type, name } = parseLockKey(key);
  return { type, name };
}
function hasChanges(r) {
  return r.scopes.some((s) => s.added.length || s.updated.length || s.removed.length);
}
function isNotable(s) {
  return Boolean(s.added.length || s.updated.length || s.removed.length || s.conflicts.length || s.overwritten.length || s.warnings.length || s.trustRequests.length || s.gitignoreUpdated?.length || s.settingsUpdated || s.held?.some((h) => h.announce));
}
function diffOperand(it) {
  return it.type === "skill" ? it.name : `${it.type}:${it.name}`;
}
function choiceCommand(verb, it, scope) {
  return `skilletor ${verb} ${diffOperand(it)} --target ${it.target} --scope ${scope}`;
}
function heldPaths(h) {
  const paths = h.paths.map((p) => `${p.path} ${p.change}`).join(", ");
  return h.missing ? `missing (${paths})` : paths;
}
function lacksStay(h) {
  return h.paths.some((p) => p.change === "added") ? " (files the render lacks stay)" : "";
}
function heldText(h, scope) {
  const discard = choiceCommand("discard", h, scope);
  const detach = choiceCommand("detach", h, scope);
  if (h.removal) {
    const why = h.removal === "undeclared" ? "no longer declared" : "renders empty now";
    return `${heldPaths(h)}; ${why} \u2014 not removed until you decide; to remove it with its edits: ${discard}${lacksStay(h)}; ` + `to keep it as your own copy: ${detach}`;
  }
  const moved = h.sourceMoved ? "the source changed too" : "the source is unchanged";
  if (h.missing) {
    return `${heldPaths(h)}; ${moved} \u2014 not reinstalled until you decide; to reinstall it: ${discard}; to keep it gone, without updates: ${detach}`;
  }
  return `${heldPaths(h)}; ${moved} \u2014 ${h.sourceMoved ? "not updated" : "kept"} until you decide: skilletor diff ${diffOperand(h)} ` + `shows the edits; to discard them: ${discard}${lacksStay(h)}; to keep them as your own copy, without updates: ${detach}`;
}
function hasNotable(r) {
  return Boolean(r.error) || r.scopes.some(isNotable);
}
function reportJson(r) {
  return JSON.stringify(r, null, 2);
}
function reportText(r) {
  if (r.error)
    return displaySafe(`skilletor: config error, nothing changed \u2014 ${r.error}`);
  const lines = [];
  for (const s of r.scopes) {
    if (!isNotable(s) && s.skipped.length === 0 && !s.adopted?.length && !s.held?.length)
      continue;
    const skipped = new Set(s.skipped.map((it) => it.key));
    lines.push(`skilletor: ${s.scope} scope`);
    for (const it of s.added)
      lines.push(`  + ${it.key} (${activationOf(it, false)})`);
    for (const it of s.updated)
      lines.push(`  ~ ${it.key} (${activationOf(it, true)})`);
    for (const it of s.adopted ?? [])
      lines.push(`  = ${it.key} (${ADOPTED})`);
    for (const it of s.removed)
      lines.push(`  - ${it.key} (${skipped.has(it.key) ? "removed: renders empty" : "removed"})`);
    const removed = new Set(s.removed.map((it) => it.key));
    for (const it of s.skipped)
      if (!removed.has(it.key))
        lines.push(`  \xB7 ${it.key} skipped (renders empty)`);
    for (const c of s.overwritten)
      lines.push(`  overwrote local change: ${c.path}`);
    for (const h of s.held ?? [])
      lines.push(`  held (local edits): ${h.key} \u2014 ${heldText(h, s.scope)}`);
    for (const c of s.conflicts)
      lines.push(`  conflict: ${c.path} ${conflictHint(c)}`);
    for (const t of s.trustRequests)
      lines.push(`  trust: source "${t.name}" (${backendLabel(t)}) \u2014 run: skilletor trust ${t.name}`);
    for (const g of s.gitignoreUpdated ?? [])
      lines.push(`  ${commitHint(g)}`);
    if (s.settingsUpdated)
      lines.push(`  ${settingsHint(s.settingsUpdated)}`);
    for (const w of s.warnings)
      lines.push(`  warning: ${w}`);
  }
  for (const w of r.warnings ?? [])
    lines.push(`skilletor: warning: ${w}`);
  for (const n of r.notes ?? [])
    lines.push(`skilletor: note: ${n}`);
  return lines.map(displaySafe).join(`
`);
}
function heldContext(scope, h) {
  const mark = h.target !== "claude" ? ` (${h.target})` : "";
  const state = h.removal ? `${h.removal === "undeclared" ? "no longer declared" : "renders empty now"}, so it is not removed` : h.missing ? `the source ${h.sourceMoved ? "changed too" : "is unchanged"}, so it is not reinstalled` : h.sourceMoved ? "the source changed too, so it gets no update" : "the source is unchanged";
  const show = h.removal || h.missing ? "" : ` Show the edits: skilletor diff ${diffOperand(h)}.`;
  const ledger = h.target === "hermes" ? ` Who made them and when: hermes curator ledger --skill ${h.name}.` : "";
  const discard = h.removal ? `removes it with its edits${lacksStay(h)}` : h.missing ? "reinstalls it" : `puts the source's version over the edits${lacksStay(h)}`;
  const detach = h.removal ? "keeps it as the user's own copy" : h.missing ? "keeps it gone, without updates" : "keeps them as the user's own copy, without updates";
  return `held (local edits) in ${scope} scope: ${h.type} ${h.name}@${h.source}${mark} \u2014 ${heldPaths(h)}; ${state}.${show}${ledger} ` + `If the user chooses: ${choiceCommand("discard", h, scope)} ${discard}; ${choiceCommand("detach", h, scope)} ${detach}`;
}
function commitHint(file) {
  return `${file} updated \u2014 commit it`;
}
function settingsHint(u) {
  const what = [];
  if (u.enabled.length)
    what.push(`enables ${u.enabled.join(", ")}`);
  if (u.declared.length)
    what.push(`declares marketplace${u.declared.length > 1 ? "s" : ""} ${u.declared.join(", ")}`);
  return `${u.path} updated (${what.join("; ")}) \u2014 commit it`;
}
function withoutRepeats(r) {
  return {
    ...r,
    scopes: r.scopes.map((s) => {
      const settings = s.settingsUpdated ? [] : s.settingsSkipped ?? [];
      if (!s.skillsMissing?.length && !settings.length)
        return s;
      const lines = new Set([
        ...(s.skillsMissing ?? []).map((b) => skillsWarning(parseLockKey(b.key).name, b.harness, b.missing)),
        ...settings
      ]);
      const { skillsMissing: _, ...rest } = s;
      return { ...rest, warnings: s.warnings.filter((w) => !lines.has(w)) };
    })
  };
}
function reportHook(report, where) {
  if (report.error)
    return { systemMessage: displaySafe(`skilletor: ${report.error}`) };
  const r = hasChanges(report) ? report : withoutRepeats(report);
  if (!hasNotable(r))
    return {};
  const changed = [];
  const updated = new Set;
  let warnings = 0;
  for (const s of r.scopes) {
    changed.push(...s.added, ...s.updated);
    for (const it of s.updated)
      updated.add(it);
    warnings += s.warnings.length + s.conflicts.length + s.trustRequests.length + s.overwritten.length;
  }
  const removed = r.scopes.reduce((n, s) => n + s.removed.length, 0);
  const held = r.scopes.flatMap((s) => (s.held ?? []).filter((h) => h.announce).map((h) => ({ scope: s.scope, h })));
  const gitignores = r.scopes.flatMap((s) => [...s.gitignoreUpdated ?? [], ...s.settingsUpdated ? [s.settingsUpdated.path] : []]);
  const at = where ? ` in ${where}` : "";
  const counts = [];
  if (changed.length)
    counts.push(`${changed.length} item(s) updated`);
  if (removed)
    counts.push(`${removed} removed`);
  if (warnings)
    counts.push(`${warnings} warning(s)`);
  if (held.length)
    counts.push(`${held.length} item(s) held (local edits)`);
  const parts = counts.length ? [`${counts.join(", ")}${at}`] : [];
  if (gitignores.length) {
    parts.push(`${gitignores.join(", ")} updated${counts.length ? "" : at} \u2014 commit ${gitignores.length > 1 ? "them" : "it"}`);
  }
  const systemMessage = displaySafe(`skilletor: ${parts.join(", ") || `changes applied${at}`}`);
  const ctx = [];
  if (changed.length) {
    ctx.push("skilletor synced items:");
    for (const it of changed) {
      const harness = parseLockKey(it.key).harness;
      const mark = isPluginKey(it.key) ? " (plugin)" : harness && harness !== "claude" ? ` (${harness})` : "";
      ctx.push(`- ${it.type} ${it.name}@${it.source}${mark}: ${activationOf(it, updated.has(it))}`);
    }
  }
  for (const s of r.scopes) {
    for (const c of s.overwritten)
      ctx.push(`- overwrote local change in ${s.scope} scope: ${c.path}`);
    for (const c of s.conflicts)
      ctx.push(`- conflict in ${s.scope} scope: ${c.path} ${conflictHint(c)}`);
    for (const t of s.trustRequests)
      ctx.push(`- untrusted source ${t.name} (${backendLabel(t)}); run: skilletor trust ${t.name}`);
    for (const g of s.gitignoreUpdated ?? [])
      ctx.push(`- ${commitHint(g)}`);
    if (s.settingsUpdated)
      ctx.push(`- ${settingsHint(s.settingsUpdated)}`);
    for (const w of s.warnings)
      ctx.push(`- warning: ${w}`);
  }
  for (const { scope, h } of held)
    ctx.push(`- ${heldContext(scope, h)}`);
  if (held.length) {
    ctx.push("- skilletor keeps held items as they are, without updates, until the user decides; doing nothing keeps them so. Tell the " + "user about them and let them decide: do not revert, merge or discard the edits yourself, and run skilletor discard or skilletor " + "detach only when the user chooses it.");
  }
  return { systemMessage, additionalContext: ctx.length ? ctx.map(displaySafe).join(`
`) : undefined };
}
function copyFailed(c) {
  return c.outcome === "no-render" || c.outcome === "hermes-home-moved" || c.outcome === "blocked";
}
var HOME_MOVED = "the Hermes home changed since the last sync (run skilletor sync first)";
function discardText(copies) {
  if (copies.length === 0)
    return "nothing to discard";
  return copies.map((c) => {
    const it = { key: c.key, ...keyToTypeName(c.key), source: "" };
    const kept = c.kept?.length ? `; files the render lacks stay: ${c.kept.join(", ")}` : "";
    const head = `${c.key} (${c.scope} scope): `;
    switch (c.outcome) {
      case "discarded":
        return `${head}local edits discarded, the render written over them (${activationOf(it, true)})${kept}`;
      case "reinstalled":
        return `${head}reinstalled (${activationOf(it, false)})${kept}`;
      case "removed":
        return `${head}removed with its local edits (${c.removal === "renders-empty" ? "renders empty now" : "no longer declared"})${kept}`;
      case "reattached":
        return `${head}back under skilletor, the render written over your copy (${activationOf(it, true)})${kept}`;
      case "reattached-empty":
        return `${head}back under skilletor; it renders empty now, so nothing was written and your files stay`;
      case "nothing":
        return `${head}nothing to discard`;
      case "no-render":
        return `${head}not discarded: no render to put over it (see the warning)`;
      case "hermes-home-moved":
        return `${head}not discarded: ${HOME_MOVED}`;
      case "blocked":
        return `${head}not discarded, nothing written: ${(c.blockedBy ?? []).join(", ")} is not a file (move or remove it yourself, then run it again)`;
    }
  }).join(`
`);
}
function detachText(copies) {
  if (copies.length === 0)
    return "nothing to detach";
  return copies.map((c) => {
    const k = parseLockKey(c.key);
    const head = `${c.key} (${c.scope} scope): `;
    switch (c.outcome) {
      case "detached":
        return `${head}detached \u2014 your own copy now, without updates; ` + `${choiceCommand("discard", { type: k.type, name: keyToTypeName(c.key).name, target: k.harness }, c.scope)} takes it back`;
      case "released":
        return `${head}detached \u2014 no longer declared, so the lock lets go of it; its files stay`;
      case "already":
        return `${head}already detached`;
      case "not-installed":
        return `${head}not installed, nothing to detach`;
      case "section":
        return `${head}not detached: a Codex rule is a section of the rules file skilletor assembles`;
      case "plugin":
        return `${head}not detached: a plugin skill is a file of the repository`;
      case "hermes-home-moved":
        return `${head}not detached: ${HOME_MOVED}`;
    }
  }).join(`
`);
}

// src/engine.ts
function cacheRootOf(ctx) {
  return ctx.cacheRoot ?? join15(ctx.stateRoot, "cache");
}
function targetDirOf(ctx, scope) {
  return scope === "user" ? claudeConfigDirOf(ctx.home, ctx.claudeConfigDir) : join15(ctx.projectDir, ".claude");
}
function baseOf(ctx, scope) {
  return scope === "user" ? ctx.home : ctx.projectDir;
}
function projectDirOf(ctx) {
  if (!ctx.projectDir || samePath(ctx.projectDir, ctx.home))
    return;
  return ctx.projectDir;
}
function projectIsHome(ctx) {
  return Boolean(ctx.projectDir) && projectDirOf(ctx) === undefined;
}
function scoped(ctx) {
  return projectIsHome(ctx) ? { ...ctx, projectDir: undefined } : ctx;
}
function claudeMemoryFiles(ctx, scope) {
  const base = baseOf(ctx, scope);
  return scope === "user" ? [join15(claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), "CLAUDE.md")] : [join15(base, "CLAUDE.md"), join15(base, ".claude", "CLAUDE.md")];
}
function codexHomeOf(ctx) {
  return (ctx.codexHome ?? process.env.CODEX_HOME) || undefined;
}
function hermesDefaultOf(ctx) {
  return defaultHermesHome(ctx.home);
}
function recordedHermesHome(ctx) {
  try {
    return new State(ctx.stateRoot).hermesHome() ?? hermesDefaultOf(ctx);
  } catch {
    return hermesDefaultOf(ctx);
  }
}
function hermesHomeOf(ctx) {
  const given = ctx.hermesHome ?? process.env.HERMES_HOME;
  return given ? resolvePath6(expandHome(given, ctx.home)) : recordedHermesHome(ctx);
}
function rootContextOf(ctx, scope) {
  const rc = { base: baseOf(ctx, scope), scope, claudeDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), codexHome: codexHomeOf(ctx), hermesHome: hermesHomeOf(ctx) };
  if (scope === "project") {
    const root = pluginRootOf(ctx.projectDir);
    if (root !== undefined)
      rc.pluginRoot = root;
  }
  return rc;
}
function pluginRootOf(projectDir) {
  try {
    return pluginItemsRoot(projectDir);
  } catch {
    return;
  }
}
function targetsOf2(ctx, config, includeProject = true) {
  const markers = ctx.markers ?? defaultMarkers(ctx.home, codexHomeOf(ctx), ctx.claudeConfigDir || process.env.CLAUDE_CONFIG_DIR || undefined);
  const configured = {
    user: config.user.targets,
    project: config.project?.targets
  };
  const projectDir = projectDirOf(ctx);
  if (includeProject && projectDir && config.project && config.project.targets === undefined) {
    const targetDir = targetDirOf(ctx, "project");
    const lockPath = join15(targetDir, "skilletor.lock.json");
    const inUse = existsSync11(join15(targetDir, "skilletor.json")) || existsSync11(join15(targetDir, "skilletor.local.json")) || existsSync11(lockPath);
    if (inUse)
      configured.projectEvidence = detectProjectHarnesses(projectDir, readLock(lockPath));
  }
  return selectTargets(configured, detectHarnesses(markers), markers);
}
function hermesOptInHint(ctx) {
  let machine;
  try {
    machine = targetsOf2(ctx, loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx) }), false).user;
  } catch {
    return;
  }
  if (machine.includes("hermes"))
    return;
  const wanted = [...machine, "hermes"].map((h) => `"${h}"`).join(", ");
  return `Hermes gets no skills: "hermes" is not in "targets"; to opt in, set "targets": [${wanted}] in ~/.claude/skilletor.json`;
}
function loadWithTargets(ctx, includeProject = true) {
  try {
    const config = loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: ctx.projectDir });
    return { config, targets: targetsOf2(ctx, config, includeProject) };
  } catch (err) {
    return { error: err.message };
  }
}
function localDir(path, home) {
  const abs = resolvePath6(expandHome(path, home));
  try {
    if (statSync5(abs).isDirectory())
      return { path: realpathSync2(abs), exists: true };
  } catch {}
  return { path: abs, exists: false };
}
function resolveBackend(src, home) {
  const b = chosenBackend(src, home);
  if (src.path !== undefined)
    b.path = pathList(src.path);
  return b;
}
function chosenBackend(src, home) {
  const origin = (kind) => src.origins[kind] ?? "project";
  const local = src.local === undefined ? undefined : localDir(src.local, home);
  if (local?.exists)
    return { kind: "local", address: local.path, origin: origin("local") };
  if (src.git !== undefined) {
    const b = { kind: "git", address: src.git, origin: origin("git") };
    if (src.ref !== undefined)
      b.ref = src.ref;
    return b;
  }
  if (src.url !== undefined)
    return { kind: "url", address: src.url, origin: origin("url") };
  if (local)
    return { kind: "local", address: local.path, origin: origin("local") };
  throw new Error(`source ${src.name} has no backend`);
}
function makeBackend(backend, cacheRoot, timeoutMs) {
  switch (backend.kind) {
    case "local":
      return new LocalSource(backend.address);
    case "git":
      return new GitSource({ url: backend.address, ref: backend.ref, cacheRoot, timeoutMs });
    case "url":
      return new UrlSource({ url: backend.address, cacheRoot, timeoutMs });
  }
}
function runResolver(cacheRoot, timeoutMs) {
  const runs = new Map;
  return (backend) => {
    const key = backendKey(backend);
    let run = runs.get(key);
    if (!run) {
      run = makeBackend(backend, cacheRoot, timeoutMs).resolve();
      runs.set(key, run);
    }
    return run;
  };
}
function backendKey(backend) {
  return JSON.stringify([backend.kind, backend.address, backend.ref ?? null]);
}
function sourcesOf(config, scope) {
  return scope === "user" ? config.userSources : config.sources;
}
function trustRequestOf(name, backend) {
  return { name, kind: backend.kind, url: backend.address };
}
function scopeSources(scopeCfg) {
  return [...new Set([...scopeCfg.install, ...scopeCfg.wildcards, ...scopeCfg.bundles].map((i) => i.source))];
}
function bundleLabel(b) {
  return `bundle:${b.name}@${b.source}`;
}
var TYPE_DIR = { skill: "skills", agent: "agents", rule: "rules" };
function sourceVersion(lock, sourceName) {
  for (const entry of Object.values(lock))
    if (entry.source === sourceName)
      return entry.version;
  return;
}
function sourceRead(backend, version) {
  const read = { kind: backend.kind, address: backend.address, version };
  if (backend.ref !== undefined)
    read.ref = backend.ref;
  if (backend.path !== undefined)
    read.path = backend.path;
  return read;
}
function checkedVersion(read, backend, lock, name) {
  if (!read)
    return sourceVersion(lock, name);
  const same = read.kind === backend.kind && read.address === backend.address && read.ref === backend.ref && JSON.stringify(read.path ?? null) === JSON.stringify(backend.path ?? null);
  return same ? read.version : undefined;
}
function userClaudeEntries(claudeDir, stateRoot) {
  const rel = relative4(claudeDir, stateRoot);
  const under = rel !== "" && !rel.startsWith("..") && !isAbsolute3(rel);
  return ["skilletor.lock.json", ...under ? [rel.split(sep5).join("/") + "/"] : [], ...LOCAL_ENTRIES];
}
function gitRemote(dir) {
  try {
    return execFileSync2("git", ["-C", dir, "remote", "get-url", "origin"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      windowsHide: true,
      env: gitEnv()
    }).trim();
  } catch {
    return "";
  }
}
function renderInputsOf(ctx, scope, scopeCfg) {
  if (scope !== "project")
    return { vars: scopeCfg.vars };
  const dir = ctx.projectDir;
  return { vars: scopeCfg.vars, project: { dir, name: basename4(dir), git_remote: gitRemote(dir) } };
}
function canonicalJson(value) {
  if (Array.isArray(value))
    return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value;
    return `{${Object.keys(obj).sort().filter((k) => obj[k] !== undefined).map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
var RENDER_FORMAT = 2;
function renderInputsHash(inputs) {
  return hashBuffer(Buffer.from(canonicalJson({ format: RENDER_FORMAT, ...inputs }), "utf8"));
}
function renderSources(scopeCfg, lock) {
  return [...new Set([...scopeSources(scopeCfg), ...Object.values(lock).map((e) => e.source)])];
}
function itemVars(inputs, sourceVars, bundleVars = {}) {
  return { ...sourceVars, ...bundleVars, ...inputs.vars };
}
function makeContext(ctx, inputs, scope, harness, targetDir, item, sourceVars, bundleVars = {}) {
  return {
    vars: itemVars(inputs, sourceVars, bundleVars),
    project: inputs.project,
    scope,
    harness,
    target: { dir: targetDir },
    host: ctx.host ?? { name: hostname2(), os: platform() },
    user: ctx.user ?? { name: os.userInfo().username, home: ctx.home },
    item: { name: item.name, type: item.type, source: item.source }
  };
}
function servingSource(config, scope, url) {
  for (const src of sourcesOf(config, scope).values()) {
    const id = src.git ?? src.url;
    if (id !== undefined && sameIdentity(id, url))
      return src.name;
  }
  return;
}
function mergeChainVars(chains, source, conflict) {
  const values = new Map;
  for (const c of chains) {
    for (const [key, value] of Object.entries(c.vars)) {
      const setter = bundleLabel({ name: c.setters[key], source });
      values.set(key, [...values.get(key) ?? [], { value, setter }]);
    }
  }
  const out = {};
  for (const [key, list] of values) {
    if (new Set(list.map((v) => JSON.stringify(v.value))).size === 1) {
      out[key] = list[0].value;
    } else {
      conflict(key, [...new Set(list.map((v) => v.setter))]);
    }
  }
  return out;
}
function withSyncLock(ctx, fn) {
  const state = new State(ctx.stateRoot, { readOnce: true });
  return state.withLock(() => {
    const cacheRoot = cacheRootOf(ctx);
    sweepUrlCache(cacheRoot);
    sweepGitCache(cacheRoot);
    return fn(state);
  }, { timeoutMs: ctx.lockTimeoutMs });
}
async function sync(ctx, opts = {}) {
  return withSyncLock(ctx, async (state) => {
    if (opts.ifChanged) {
      const chk = await check(ctx, { scope: opts.scope, local: true });
      if (!chk.changed && !chk.error)
        return { scopes: [] };
    }
    return syncInner(scoped(ctx), opts, state);
  });
}
async function syncInner(ctx, opts, state) {
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded)
    return { scopes: [], error: loaded.error };
  const { config, targets } = loaded;
  const sel = opts.scope ?? "all";
  const report = { scopes: [] };
  const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
  const noCopy = [];
  if (sel === "user" || sel === "all") {
    report.scopes.push(await syncScope(ctx, config, config.user, "user", targets.user, opts, state, resolveSource, noCopy));
    const userLock = readLock(join15(targetDirOf(ctx, "user"), "skilletor.lock.json"));
    if (!targets.user.includes("hermes") && !Object.keys(userLock).some((key) => parseLockKey(key).harness === "hermes")) {
      state.putHermesHome(undefined);
    }
  }
  if ((sel === "project" || sel === "all") && config.project) {
    if (targets.projectUnresolved) {
      const rep = emptyScopeReport("project");
      rep.warnings.push(...targets.warnings);
      report.scopes.push(rep);
    } else {
      const rep = await syncScope(ctx, config, config.project, "project", targets.project, opts, state, resolveSource, noCopy);
      rep.warnings.unshift(...targets.warnings);
      report.scopes.push(rep);
    }
  }
  const trust = hookTrustWarning(ctx, targets);
  if (trust)
    report.warnings = [trust];
  const notes = runNotes(noCopy);
  if (notes.length)
    report.notes = notes;
  return report;
}
var HARNESS_LABEL = { claude: "Claude Code", codex: "Codex", hermes: "Hermes" };
var NO_COUNTERPART = { hermes: "Hermes has no agent files and no rules directory" };
var SERVED_FROM = { codex: ".agents/skills" };
function runNotes(noCopy) {
  const groups = new Map;
  for (const n of noCopy) {
    const id = n.via === undefined ? n.harness : `${n.harness} ${n.scope} ${n.via}`;
    const g = groups.get(id) ?? { first: n, counts: new Map };
    g.counts.set(n.type, (g.counts.get(n.type) ?? 0) + 1);
    groups.set(id, g);
  }
  return [...groups.values()].map(({ first, counts }) => {
    const label = HARNESS_LABEL[first.harness];
    const what = ["skill", "agent", "rule"].filter((t) => counts.has(t)).map((t) => `${counts.get(t)} ${t}(s)`).join(" and ");
    if (first.via === undefined) {
      return `${what} not installed for ${label} (${NO_COUNTERPART[first.harness] ?? `${label} has no counterpart`})`;
    }
    return `${what} not installed for ${label} in the ${first.scope} scope ` + `(${label} reads the ${HARNESS_LABEL[first.via]} copy in ${SERVED_FROM[first.via] ?? "its own root"})`;
  });
}
function hookTrustWarning(ctx, targets) {
  if (!targets.user.includes("codex"))
    return;
  const codexHome = codexHomeOf(ctx) || join15(ctx.home, ".codex");
  if (codexHookTrusted(codexHome))
    return;
  return `Codex has not trusted skilletor's SessionStart hook (no trusted_hash for it in ${join15(codexHome, "config.toml")}); ` + "until you trust it with /hooks in Codex, Codex sessions get no syncs and no rules";
}
async function syncScope(ctx, config, scopeCfg, scope, harnesses, opts, state, resolveSource, noCopy) {
  try {
    return await syncScopeRun(ctx, config, scopeCfg, scope, harnesses, opts, state, resolveSource, noCopy);
  } catch (err) {
    try {
      const lockPath = join15(targetDirOf(ctx, scope), "skilletor.lock.json");
      state.putUnreached(lockPath, []);
      state.putSourcesRead(lockPath, {});
      state.putRenderInputs(lockPath, undefined);
    } catch {}
    throw err;
  }
}
async function syncScopeRun(ctx, config, scopeCfg, scope, harnesses, opts, state, resolveSource, noCopy, collect, preview) {
  const rep = emptyScopeReport(scope);
  const targetDir = targetDirOf(ctx, scope);
  const base = baseOf(ctx, scope);
  const rc = rootContextOf(ctx, scope);
  if (scope === "user" && !harnesses.includes("hermes"))
    rc.hermesHome = recordedHermesHome(ctx);
  const lockPath = join15(targetDir, "skilletor.lock.json");
  if (scope === "user" && !collect && !preview) {
    moveHermesHome(ctx, state, targetDir, rc, harnesses, rep.warnings, !opts.force && (scopeCfg.keepLocalEdits ?? []).includes("hermes"));
  }
  const oldLock = readLock(lockPath);
  const gitignoreOn = scopeCfg.gitignore !== false;
  let inputs;
  const inputsOf = () => inputs ??= renderInputsOf(ctx, scope, scopeCfg);
  const needed = scopeSources(scopeCfg);
  const sources = sourcesOf(config, scope);
  const resolved = new Map;
  const resolveAll = async (names) => {
    const outcomes = await Promise.all([...new Set(names)].filter((n) => !resolved.has(n)).map(async (name) => {
      const src = sources.get(name);
      if (!src)
        return { name, value: null, warning: `unknown source: ${name}` };
      try {
        const backend = resolveBackend(src, ctx.home);
        if (!state.isTrusted(name, backend))
          return { name, value: null, trust: trustRequestOf(name, backend) };
        const loc = await resolveSource(backend);
        return { name, value: { dir: loc.dir, version: loc.version, backend }, warning: loc.warning };
      } catch (err) {
        return { name, value: null, warning: `source ${name}: ${err.message}` };
      }
    }));
    for (const o of outcomes) {
      if (o.warning && !rep.warnings.includes(o.warning))
        rep.warnings.push(o.warning);
      if (o.trust)
        rep.trustRequests.push(o.trust);
      resolved.set(o.name, o.value);
    }
  };
  await resolveAll(needed);
  const plan = [];
  const keep = Object.keys(oldLock).filter((key) => rootOfKey(rc, key) === undefined);
  const catalogs = new Map;
  const keyInfo = new Map;
  const catalogOf = (source) => {
    if (catalogs.has(source))
      return catalogs.get(source);
    const r = resolved.get(source);
    let cat = null;
    if (r) {
      try {
        cat = scan2(r.dir, r.backend.path);
      } catch (err) {
        rep.warnings.push(`source ${source}: ${err.message}`);
      }
    }
    catalogs.set(source, cat);
    return cat;
  };
  const harnessesFor = (type) => receivers(harnesses, type, scope);
  const keepIfLocked = (target, type, into) => {
    if (into) {
      if (pluginKey(target) in oldLock)
        keep.push(pluginKey(target));
      return;
    }
    for (const h of harnessesFor(type)) {
      const key = lockKey(h, target);
      if (key in oldLock)
        keep.push(key);
    }
  };
  const lookup = (item) => {
    const r = resolved.get(item.source);
    const cat = catalogOf(item.source);
    if (!r || !cat) {
      keepIfLocked(item.target, item.type, item.into);
      return;
    }
    const catItem = cat.items.find((ci) => ci.type === item.type && ci.name === item.name);
    if (!catItem) {
      rep.warnings.push(`item not found in source ${item.source}: ${item.type} ${item.name}`);
      keepIfLocked(item.target, item.type, item.into);
      return;
    }
    if (catItem.error !== undefined) {
      rep.warnings.push(`${item.type} ${item.name}@${item.source}: ${catItem.error}; an installed copy stays`);
      keepIfLocked(item.target, item.type, item.into);
      return;
    }
    return { r, cat, catItem };
  };
  const buildItem = (item, extra = {}) => {
    if (collect) {
      const found = lookup(item);
      if (!found)
        return;
      const ri = {
        type: item.type,
        name: item.name,
        source: item.source,
        declaredBy: extra.declaredBy ?? [],
        sourceDir: found.r.dir,
        item: found.catItem,
        vars: itemVars(inputsOf(), found.cat.meta.vars ?? {}, extra.bundleVars)
      };
      if (extra.via?.length)
        ri.via = extra.via;
      collect.items.push(ri);
      return;
    }
    if (item.into === "plugin") {
      buildPluginItem(item);
      return;
    }
    const targets = harnessesFor(item.type);
    for (const h of harnesses) {
      if (targets.includes(h))
        continue;
      const via = servedVia(harnesses, h, item.type, scope);
      noCopy.push(via === undefined ? { harness: h, type: item.type, scope } : { harness: h, type: item.type, scope, via });
    }
    if (targets.length === 0)
      return;
    for (const h of targets) {
      const key = lockKey(h, item.target);
      keyInfo.set(key, { key, type: item.type, name: item.name, source: item.source });
    }
    const found = lookup(item);
    if (!found)
      return;
    const { r, cat, catItem } = found;
    for (const h of targets) {
      const key = lockKey(h, item.target);
      const root = rootOf(rc, h, item.type);
      let output;
      let executable;
      try {
        output = build(catItem, r.dir, () => makeContext(ctx, inputsOf(), scope, h, root, item, cat.meta.vars ?? {}, extra.bundleVars));
        executable = item.type === "skill" ? executables(catItem, r.dir) : new Set;
      } catch (err) {
        const where = harnesses.length > 1 ? ` (${h})` : "";
        rep.warnings.push(`template error in ${item.type} ${item.name}${where}: ${err.message}`);
        if (key in oldLock)
          keep.push(key);
        continue;
      }
      const planItem = { key, type: item.type, name: item.name, source: item.source, version: r.version, output };
      if (extra.via?.length)
        planItem.via = extra.via;
      if (isBlockType(h, item.type))
        planItem.inBlock = true;
      if (rendersEmpty(catItem, output)) {
        planItem.output = new Map;
        planItem.skipped = "renders-empty";
      } else {
        try {
          const conv = convertForTarget(h, item.type, item.name, output);
          for (const w of conv.warnings)
            rep.warnings.push(`${item.type} ${item.name} (${h}): ${w}`);
          planItem.output = conv.output;
          if (conv.skipped)
            planItem.skipped = "renders-empty";
        } catch (err) {
          rep.warnings.push(`${item.type} ${item.name} (${h}): ${err.message}`);
          if (key in oldLock)
            keep.push(key);
          continue;
        }
      }
      if (!planItem.skipped) {
        const placed = placeOutput(h, item.type, planItem.output);
        planItem.output = placed.output;
        if (placed.claims.length)
          planItem.claims = placed.claims;
        if (item.type === "skill" && gitignoreOn) {
          planItem.output = withSkillGitignore(planItem.output, item.name);
          executable.delete(skillGitignorePath(item.name));
        }
        if (executable.size > 0)
          planItem.executable = executable;
      }
      plan.push(planItem);
    }
  };
  const buildPluginItem = (item) => {
    const key = pluginKey(item.target);
    keyInfo.set(key, { key, type: item.type, name: item.name, source: item.source });
    const root = rc.pluginRoot;
    if (root === undefined) {
      rep.warnings.push(`skill ${item.name}@${item.source}: no plugin manifest (${PLUGIN_MANIFEST}); an installed copy stays`);
      if (key in oldLock)
        keep.push(key);
      return;
    }
    const found = lookup(item);
    if (!found)
      return;
    const { r, cat, catItem } = found;
    let output;
    let executable;
    try {
      output = build(catItem, r.dir, () => makeContext(ctx, inputsOf(), scope, "claude", root, item, cat.meta.vars ?? {}));
      executable = executables(catItem, r.dir);
    } catch (err) {
      rep.warnings.push(`template error in ${item.type} ${item.name} (plugin): ${err.message}`);
      if (key in oldLock)
        keep.push(key);
      return;
    }
    const planItem = { key, type: item.type, name: item.name, source: item.source, version: r.version, output, adoptIdentical: true };
    if (rendersEmpty(catItem, output)) {
      planItem.output = new Map;
      planItem.skipped = "renders-empty";
    } else if (executable.size > 0) {
      planItem.executable = executable;
    }
    plan.push(planItem);
  };
  const offers = new Map;
  const targetKey = (type, name) => `${TYPE_DIR[type]}/${nameKey(name)}`;
  const offer = (type, name, o) => {
    const key = targetKey(type, name);
    const entry = offers.get(key) ?? { type, offers: [] };
    if (!entry.offers.some((x) => x.from === o.from && x.name === name))
      entry.offers.push({ ...o, name });
    offers.set(key, entry);
  };
  const lockedItems = Object.entries(oldLock).map(([key, entry]) => ({ ...keyToTypeName(key), entry }));
  for (const w of scopeCfg.wildcards) {
    const cat = catalogOf(w.source);
    if (cat) {
      const hits = cat.items.filter((ci) => ci.type === w.type && matchesPattern(w.pattern, ci.name));
      if (hits.length === 0 && w.pattern !== WILDCARD)
        rep.warnings.push(`${w.type} wildcard ${w.raw} matches nothing in source ${w.source}`);
      for (const ci of hits)
        offer(w.type, ci.name, { from: w.raw, source: w.source, live: true });
    } else {
      for (const l of lockedItems) {
        if (l.entry.source === w.source && l.type === w.type && matchesPattern(w.pattern, l.name)) {
          offer(l.type, l.name, { from: w.raw, source: w.source, live: false });
        }
      }
    }
  }
  const expansions = scopeCfg.bundles.map((b) => {
    const label = bundleLabel(b);
    const cat = catalogOf(b.source);
    let expanded;
    if (cat) {
      try {
        expanded = expandBundle(cat, b.name);
      } catch (err) {
        if (!(err instanceof BundleError))
          throw err;
        rep.warnings.push(`${label}: ${err.message}; its installed items are kept`);
      }
    }
    const foreign = (expanded?.foreign ?? []).map((f) => ({ f, served: servingSource(config, scope, f.url) }));
    return { b, label, expanded, foreign };
  });
  await resolveAll(expansions.flatMap((x) => x.foreign.flatMap((y) => y.served ? [y.served] : [])));
  for (const { b, label, expanded, foreign } of expansions) {
    const keepFromLock = (match) => {
      for (const l of lockedItems) {
        if (l.entry.via?.includes(label) && match(l))
          offer(l.type, l.name, { from: label, source: l.entry.source, live: false, via: label });
      }
    };
    if (!expanded) {
      keepFromLock(() => true);
      continue;
    }
    for (const w of expanded.warnings)
      rep.warnings.push(`bundle ${w.bundle}@${b.source}: ${w.message}`);
    for (const m of expanded.items) {
      offer(m.type, m.name, { from: label, source: b.source, live: true, via: label, chains: m.chains });
    }
    const missing = [];
    for (const { f, served } of foreign) {
      const cat = served ? catalogOf(served) : null;
      if (!served) {
        if (!missing.some((u) => sameIdentity(u, f.url))) {
          missing.push(f.url);
          rep.warnings.push(`bundle ${b.name}@${b.source} needs ${f.spec} (${f.url}): run skilletor install ${label}`);
        }
      }
      if (!cat) {
        keepFromLock((l) => l.type === f.type && l.entry.source !== b.source && matchesPattern(f.name, l.name) && (!served || l.entry.source === served));
        continue;
      }
      const hits = matchEntry(cat, f.type, f.name);
      const miss = entryMiss(f.type, f.name, hits.length);
      if (miss)
        rep.warnings.push(`bundle ${f.chain.path.at(-1)}@${b.source}: ${miss.replace(/ in the source$/, "")} in ${served}`);
      for (const ci of hits) {
        offer(ci.type, ci.name, { from: label, source: served, live: true, via: label, chains: [f.chain] });
      }
    }
  }
  const explicit = new Map;
  for (const item of scopeCfg.install) {
    explicit.set(targetKey(item.type, item.name), { source: item.source, raw: item.raw });
    const via = (offers.get(targetKey(item.type, item.name))?.offers ?? []).flatMap((x) => x.via && x.source === item.source && x.name === item.name ? [x.via] : []);
    buildItem(item, { via, declaredBy: [item.raw] });
  }
  const varConflicts = new Map;
  for (const [key, o] of offers) {
    const claim = explicit.get(key);
    if (claim) {
      for (const x of o.offers) {
        if (x.source !== claim.source) {
          rep.warnings.push(`${o.type} "${x.name}" from ${x.from} ignored: explicitly declared as ${claim.raw}`);
        }
      }
      continue;
    }
    const names = [...new Set(o.offers.map((x) => x.name))];
    if (new Set(o.offers.map((x) => x.source)).size > 1) {
      const from = [...new Set(o.offers.map((x) => x.from))];
      rep.warnings.push(`${o.type} ${names.map((n) => `"${n}"`).join(" and ")} offered by ${from.join(" and ")}; skipped`);
      for (const name of names)
        keepIfLocked(`${TYPE_DIR[o.type]}/${name}`, o.type);
      continue;
    }
    const source = o.offers[0].source;
    for (const name of names) {
      const mine = o.offers.filter((x) => x.name === name);
      const target = `${TYPE_DIR[o.type]}/${name}`;
      const live = mine.filter((x) => x.live);
      if (live.length === 0) {
        keepIfLocked(target, o.type);
        continue;
      }
      if (!isValidItemName(name)) {
        rep.warnings.push(`${o.type} "${name}" from ${live[0].from} skipped: invalid item name`);
        continue;
      }
      const via = mine.flatMap((x) => x.via ? [x.via] : []);
      const chains = live.flatMap((x) => x.chains ?? []);
      const bundleVars = mergeChainVars(chains, source, (key, setters) => {
        const k = `"${key}": ${setters.join(" and ")}`;
        varConflicts.set(k, [...varConflicts.get(k) ?? [], `${o.type} ${name}`]);
      });
      buildItem({ type: o.type, name, source, target }, { bundleVars, via, declaredBy: [...new Set(live.map((x) => x.from))] });
    }
  }
  for (const [k, items] of varConflicts) {
    rep.warnings.push(`bundle vars conflict on ${k} set different values; neither applies to ${items.join(", ")}`);
  }
  if (collect) {
    collectSources(collect, ctx, sources, resolved, catalogs, rep);
    return rep;
  }
  const keepsEdits = (key) => {
    const h = parseLockKey(key).harness;
    return !isPluginKey(key) && h !== undefined && (scopeCfg.keepLocalEdits ?? []).includes(h);
  };
  if (preview) {
    preview({ plan, oldLock, keep, keepsEdits, rootOf: (key) => rootOfKey(rc, key) ?? targetDir, explicit: scopeCfg.install });
    return rep;
  }
  if (ctx.deadline !== undefined && Date.now() > ctx.deadline) {
    throw new Error(`sync stopped before applying the ${scope} scope: its sources took too long`);
  }
  const labelOf = (abs) => {
    const rel = relative4(base, abs);
    return rel.startsWith("..") || isAbsolute3(rel) ? abs : toPosix(rel);
  };
  const result = apply(plan, {
    targetDir,
    force: opts.force,
    keep,
    rootOf: (key) => rootOfKey(rc, key) ?? targetDir,
    keepLocalEdits: keepsEdits
  });
  const rules = Object.values(oldLock).some((e) => e.block) || plan.some((p) => p.inBlock) || existsSync11(join15(rootOf(rc, "codex", "rule"), RULES_FILE)) ? syncCodexRules({ ctx, scope, harnesses, rc, oldLock, plan, lockPath, labelOf, warnings: rep.warnings }) : { overwritten: [], exists: false, written: false };
  {
    const newLock = readLock(lockPath);
    const inUse = scope === "user" || projectInUse(targetDir, newLock);
    const codexRoot = rootOf(rc, "codex", "rule");
    const inWorkTree = (dir) => {
      try {
        return (ctx.isGitWorkTree ?? isGitWorkTree)(dir);
      } catch {
        return false;
      }
    };
    const holdsManaged = (rootDir) => Object.entries(newLock).some(([key, e]) => !e.block && Object.keys(e.files).length > 0 && rootOfKey(rc, key) === rootDir);
    for (const rootDir of allRoots(rc)) {
      let entries = [];
      if (inUse && rootDir === targetDir) {
        entries = scope === "project" ? PROJECT_CLAUDE_ENTRIES : userClaudeEntries(targetDir, ctx.stateRoot);
      } else if (inUse && rootDir === codexRoot && (rules.exists || holdsManaged(rootDir))) {
        entries = CODEX_ENTRIES;
      }
      const enabled = gitignoreOn && entries.length > 0 && (scope === "project" || inWorkTree(rootDir));
      const change = updateGitignore({ dir: rootDir, entries, enabled });
      if (change === "created" || change === "changed") {
        (rep.gitignoreUpdated ??= []).push(scopeLabel(scope, base, join15(rootDir, ".gitignore")));
      }
    }
    if (scope === "project") {
      try {
        const change = updateWorktreeInclude({ dir: base, entries: worktreeIncludeEntries(rc), enabled: gitignoreOn && inUse });
        if (change === "created" || change === "changed") {
          (rep.gitignoreUpdated ??= []).push(scopeLabel(scope, base, join15(base, WORKTREE_INCLUDE)));
        }
      } catch (err) {
        rep.warnings.push(`${WORKTREE_INCLUDE} not updated: ${err.message}`);
      }
    }
  }
  const finalLock = readLock(lockPath);
  const settings = claudeSettingsPlan(ctx, config, scope, harnesses, finalLock);
  if (settings) {
    const label = scopeLabel(scope, base, settingsFileOf(ctx));
    rep.warnings.push(...settings.warnings);
    if (settings.warnings.length)
      rep.settingsSkipped = settings.warnings;
    if (settings.next !== undefined) {
      try {
        atomicWrite(settingsFileOf(ctx), settings.next);
        rep.settingsUpdated = { path: label, enabled: settings.enabled, declared: settings.declared };
      } catch (err) {
        rep.warnings.push(`${label} not updated: ${err.message}`);
      }
    }
  }
  if (gitignoreOn) {
    const written = result.written.filter((w) => !isPluginKey(w.key)).map((w) => ({
      root: rootOfKey(rc, w.key) ?? targetDir,
      key: w.key,
      path: w.path
    }));
    if (rules.written)
      written.push({ root: rootOf(rc, "codex", "rule"), path: RULES_FILE });
    rep.warnings.push(...trackedWarnings(ctx, scope, base, written));
  }
  const toChange = (key) => keyInfo.get(key) ?? { key, ...keyToTypeName(key), source: oldLock[key]?.source ?? "?" };
  rep.added = result.added.map(toChange);
  rep.updated = result.updated.map(toChange);
  rep.removed = result.removed.map(toChange);
  rep.unchanged = result.unchanged.map(toChange);
  if (result.adopted.length)
    rep.adopted = result.adopted.map(toChange);
  rep.skipped = result.skipped.map(toChange);
  const shown = (c) => {
    const root = rootOfKey(rc, c.key) ?? targetDir;
    return { path: root === targetDir ? c.path : labelOf(join15(root, c.path)) };
  };
  rep.conflicts = result.conflicts.map(({ key, path, ...how }) => ({ ...shown({ key, path }), ...how }));
  rep.overwritten = [...result.overwritten.map(shown), ...rules.overwritten.map((path) => ({ path }))];
  for (const l of result.leftInPlace) {
    rep.warnings.push(`${shown(l).path} is a symbolic link: files of ${l.key} behind it left in place (never deleted through a link)`);
  }
  const marks = state.held(lockPath);
  const heldNow = {};
  for (const h of result.held) {
    const output = plan.find((p) => p.key === h.key)?.output;
    const mark = h.removal ? `removal:${h.removal}` : renderMark(output ?? new Map);
    heldNow[h.key] = mark;
    const harness = parseLockKey(h.key).harness;
    const item = {
      ...toChange(h.key),
      target: harness,
      paths: h.paths.map((e) => ({ path: shown({ key: h.key, path: e.path }).path, change: e.change })),
      sourceMoved: h.sourceMoved
    };
    if (h.removal)
      item.removal = h.removal;
    if (h.missing)
      item.missing = true;
    if (marks[h.key] !== mark)
      item.announce = true;
    (rep.held ??= []).push(item);
  }
  const reachable = (name) => Boolean(resolved.get(name)) && catalogs.get(name) !== null;
  const untrusted = new Set(rep.trustRequests.map((t) => t.name));
  const allRead = [...resolved.keys()].every((name) => reachable(name) || untrusted.has(name));
  const planned = new Set(plan.map((p) => p.key));
  for (const [key, mark] of Object.entries(marks)) {
    if (!(key in heldNow) && !planned.has(key) && finalLock[key] && !result.removed.includes(key) && !(allRead && reachable(finalLock[key].source) && !stillEdited(ctx, scope, harnesses, key, finalLock[key])))
      heldNow[key] = mark;
  }
  state.putHeld(lockPath, heldNow);
  const skills = skillsOf(ctx, scope, finalLock);
  for (const b of skills)
    rep.warnings.push(skillsWarning(parseLockKey(b.key).name, b.harness, b.missing));
  if (skills.length)
    rep.skillsMissing = skills;
  const served = new Map(expansions.map((x) => [x.label, x.foreign.flatMap((f) => f.served ? [f.served] : [])]));
  state.putUnreached(lockPath, scopeDrift(ctx, config, scope, harnesses, finalLock, served).filter((d) => d.sources.every(reachable)).map((d) => d.id));
  const before = state.sourcesRead(lockPath);
  const read = {};
  for (const [name, r] of resolved) {
    if (r && reachable(name))
      read[name] = sourceRead(r.backend, r.version);
    else if (before[name])
      read[name] = before[name];
  }
  state.putSourcesRead(lockPath, read);
  if (renderSources(scopeCfg, finalLock).length === 0) {
    state.putRenderInputs(lockPath, undefined);
  } else if (allRead) {
    state.putRenderInputs(lockPath, renderInputsHash(inputsOf()));
  }
  return rep;
}
function heldOf(ctx, scope, scopeCfg, lock) {
  const keeps = scopeCfg.keepLocalEdits ?? [];
  if (keeps.length === 0)
    return {};
  const rc = rootContextOf(ctx, scope);
  const targetDir = targetDirOf(ctx, scope);
  const base = baseOf(ctx, scope);
  const held = [];
  const extraFiles = [];
  for (const [key, entry] of Object.entries(lock)) {
    const h = parseLockKey(key).harness;
    if (isPluginKey(key) || h === undefined || !keeps.includes(h) || entry.skipped || entry.block || entry.detached)
      continue;
    const root = rootOfKey(rc, key) ?? targetDir;
    const edits = localEdits(key, root, entry);
    const missing = edits.length > 0 && Object.keys(entry.files).every((f) => edits.some((e) => e.path === f && e.change === "deleted"));
    if (holds(edits)) {
      held.push({ key, ...missing ? { missing: true } : {}, paths: edits.map((e) => ({ path: shownPath(base, targetDir, root, e.path), change: e.change })) });
    } else if (edits.length > 0)
      extraFiles.push({ key, paths: edits.map((e) => shownPath(base, targetDir, root, e.path)) });
  }
  return { ...held.length ? { held } : {}, ...extraFiles.length ? { extraFiles } : {} };
}
function shownPath(base, targetDir, root, path) {
  if (root === targetDir)
    return path;
  const rel = relative4(base, join15(root, path));
  return rel.startsWith("..") || isAbsolute3(rel) ? join15(root, path) : toPosix(rel);
}
function renderMark(output) {
  const lines = [...output].map(([rel, buf]) => `${rel}\x00${hashBuffer(buf)}`).sort();
  return hashBuffer(Buffer.from(lines.join(`
`), "utf8"));
}
function settingsFileOf(ctx) {
  return join15(targetDirOf(ctx, "project"), "settings.json");
}
function claudeSettingsPlan(ctx, config, scope, harnesses, lock) {
  if (scope !== "project" || config.project?.claudeSettings === false || !harnesses.includes("claude"))
    return;
  if (!existsSync11(join15(targetDirOf(ctx, scope), "skilletor.json")))
    return;
  const file = settingsFileOf(ctx);
  const label = scopeLabel(scope, ctx.projectDir, file);
  try {
    const plan = planClaudeSettings({
      file,
      label,
      projectDir: ctx.projectDir,
      claudeDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir),
      pluginRoot: ctx.pluginRoot ?? (process.env.CLAUDE_PLUGIN_ROOT || undefined)
    });
    if (plan.next !== undefined && config.project?.targets === undefined) {
      const machine = targetsOf2(ctx, config, false).user;
      const projected = selectTargets({
        user: machine,
        projectEvidence: detectProjectHarnesses(ctx.projectDir, lock, plan.next)
      }, []);
      if (projected.projectUnresolved || projected.project.join(",") !== harnesses.join(",")) {
        return { enabled: [], declared: [], warnings: [
          ...plan.warnings,
          `${label} not updated: the plugin requirement would change implicitly selected project targets; ` + `set "targets" in the project's .claude/skilletor.json or .claude/skilletor.local.json, then sync`
        ] };
      }
    }
    return plan;
  } catch (err) {
    return { enabled: [], declared: [], warnings: [`${label} not updated: ${err.message}`] };
  }
}
function projectInUse(targetDir, lock) {
  return Object.keys(lock).length > 0 || existsSync11(join15(targetDir, "skilletor.json")) || existsSync11(join15(targetDir, "skilletor.local.json"));
}
function worktreeIncludeEntries(rc) {
  const at = (abs, suffix = "") => `/${toPosix(relative4(rc.base, abs))}${suffix}`;
  const claude = join15(rc.base, ".claude");
  const out = new Set([at(join15(claude, "skilletor.lock.json")), at(join15(claude, "skilletor.local.json"))]);
  for (const h of HARNESSES) {
    for (const type of ITEM_TYPES) {
      const root = rootOf(rc, h, type);
      if (root === undefined)
        continue;
      if (isBlockType(h, type))
        out.add(at(join15(root, RULES_FILE)));
      else if (type === "skill")
        out.add(at(join15(root, "skills"), "/"));
      else if (LAYOUTS[h].localTypes?.includes(type))
        out.add(at(join15(root, `${type}s`), "/**/.local.*"));
    }
  }
  return [...out].sort();
}
function scopeLabel(scope, base, abs) {
  const rel = relative4(base, abs);
  if (rel.startsWith("..") || isAbsolute3(rel))
    return abs;
  const shown = rel.split(sep5).join("/");
  return scope === "user" ? `~/${shown}` : shown;
}
function trackedWarnings(ctx, scope, base, written) {
  const byRoot = new Map;
  for (const w of written)
    byRoot.set(w.root, [...byRoot.get(w.root) ?? [], w]);
  const test = ctx.gitTracked ?? gitTracked;
  const out = [];
  for (const [root, list] of byRoot) {
    let tracked;
    try {
      tracked = new Set(test(root, [...new Set(list.map((w) => w.path))]));
    } catch {
      continue;
    }
    const items = new Map;
    for (const w of list) {
      if (!tracked.has(w.path))
        continue;
      const id = w.key ?? w.path;
      const item = items.get(id) ?? { key: w.key, paths: [] };
      item.paths.push(w.path);
      items.set(id, item);
    }
    for (const { key, paths } of items.values()) {
      const k = key === undefined ? undefined : parseLockKey(key);
      const skill = k?.type === "skill";
      const targets = skill ? [k.target] : paths;
      const r = skill ? " -r" : "";
      const cmd = scope === "project" ? `git rm${r} --cached ${targets.map((p) => shellWord(scopeLabel(scope, base, join15(root, p)))).join(" ")}` : `git -C ${shellWord(scopeLabel(scope, base, root))} rm${r} --cached ${targets.map(shellWord).join(" ")}`;
      const label = key ?? scopeLabel(scope, base, join15(root, paths[0]));
      out.push(`${label} is tracked by git although skilletor manages it \u2014 untrack it: ${cmd}`);
    }
  }
  return out;
}
function shellWord(s) {
  if (s.startsWith("~/"))
    return "~/" + shellWord(s.slice(2));
  return /^[\w./@%+=:,-]+$/.test(s) ? s : `'${s.replace(/'/g, "'\\''")}'`;
}
function skillsOf(ctx, scope, lock, only) {
  const rc = rootContextOf(ctx, scope);
  const roots = { home: ctx.home, claudeConfigDir: claudeConfigDirOf(ctx.home, ctx.claudeConfigDir), projectDir: scope === "project" ? ctx.projectDir : undefined };
  let skillDirs;
  const out = [];
  for (const [key, entry] of Object.entries(lock)) {
    const k = parseLockKey(key);
    if (k.harness !== "claude" || k.type !== "agent" || entry.skipped || entry.block || only && !only.has(key))
      continue;
    const root = rootOfKey(rc, key);
    const file = Object.keys(entry.files)[0];
    if (!root || !file)
      continue;
    skillDirs ??= skillRoots(scope, roots);
    const missing = missingSkills(join15(root, file), skillDirs);
    if (missing?.length)
      out.push({ key, harness: k.harness, missing });
  }
  return out;
}
function syncCodexRules(a) {
  const { ctx, scope, rc, oldLock, labelOf, warnings } = a;
  const rulesFile = join15(rootOf(rc, "codex", "rule"), RULES_FILE);
  const rulesLabel = labelOf(rulesFile);
  const agentsFile = join15(scope === "user" ? rootOf(rc, "codex", "rule") : rc.base, "AGENTS.md");
  const agentsLabel = labelOf(agentsFile);
  const LEGACY = "AGENTS.md";
  let fileText = null;
  try {
    fileText = readFileSync12(rulesFile, "utf8");
  } catch {}
  const current = fileText === null ? new Map : parseRulesFile(fileText);
  const agents = inspectAgentsMd(agentsFile);
  const legacy = agents.ok ? agents.parsed?.sections : undefined;
  const planned = new Map(a.plan.filter((p) => p.inBlock && !p.skipped).map((p) => [p.key, p.output.get(RULES_FILE).toString("utf8")]));
  const newLock = readLock(a.lockPath);
  let lockMigrated = false;
  const sections = [];
  const overwritten = [];
  for (const [key, entry] of Object.entries(newLock)) {
    if (!entry.block || entry.skipped)
      continue;
    const name = parseLockKey(key).name;
    const prevHash = oldLock[key]?.skipped ? undefined : oldLock[key]?.files[RULES_FILE];
    const onDisk = current.get(name) ?? (oldLock[key]?.files[LEGACY] !== undefined ? legacy?.get(name) : undefined);
    if (entry.files[LEGACY] !== undefined && entry.files[RULES_FILE] === undefined) {
      entry.files = { [RULES_FILE]: entry.files[LEGACY] };
      lockMigrated = true;
    }
    const text = planned.get(key) ?? onDisk?.text;
    if (text === undefined)
      continue;
    if (prevHash !== undefined && (!onDisk || hashBuffer(Buffer.from(onDisk.text, "utf8")) !== prevHash)) {
      overwritten.push(`${rulesLabel}#rules/${name}`);
    }
    sections.push({ name, source: entry.source, text });
  }
  if (lockMigrated)
    writeLock(a.lockPath, newLock);
  sections.sort((x, y) => x.name < y.name ? -1 : x.name > y.name ? 1 : 0);
  const next = rulesFileText(scope, sections);
  let exists = fileText !== null;
  let written = false;
  try {
    if (next !== fileText) {
      if (next === null)
        rmSync7(rulesFile, { force: true });
      else
        atomicWrite(rulesFile, next);
      written = next !== null;
    }
    exists = next !== null;
  } catch (err) {
    warnings.push(`${rulesLabel}: cannot write the Codex rules file (${err.message})`);
  }
  const want = exists;
  let state = agents;
  const memory = want && a.harnesses.includes("claude") ? claudeMemoryFiles(ctx, scope).find((f) => sameFile(f, agentsFile)) : undefined;
  if (state.ok && memory)
    state = { ok: false, reason: `is the same file as ${labelOf(memory)} (Claude Code would read it)` };
  if (!state.ok) {
    const why = state.reason;
    if (want || state.reason.startsWith("malformed")) {
      warnings.push(`${agentsLabel}${why.startsWith("is ") ? " " : ": "}${why}; pointer to the Codex rules not written`);
    }
    return { overwritten, exists, written };
  }
  const shownRules = scope === "user" ? rulesFile : `.codex/${RULES_FILE}`;
  const agentsNext = withBlock(state.text, want ? pointerLines(scope, shownRules) : null);
  if (agentsNext !== state.text) {
    if (agentsNext === null)
      rmSync7(agentsFile, { force: true });
    else
      atomicWrite(agentsFile, agentsNext);
  }
  if (want) {
    const override = join15(dirname5(agentsFile), "AGENTS.override.md");
    if (existsSync11(override)) {
      warnings.push(`${labelOf(override)} exists; Codex reads it instead of AGENTS.md, so the pointer to the skilletor rules is not seen`);
    }
    if (scope === "project" && agentsNext !== null) {
      const limit = projectDocLimit(codexHomeOf(ctx) || join15(ctx.home, ".codex"));
      const bytes = Buffer.byteLength(agentsNext, "utf8");
      if (bytes > limit) {
        warnings.push(`${agentsLabel} is ${bytes} bytes; Codex reads at most ${limit} bytes of project instructions ` + "(project_doc_max_bytes), so the pointer to the rules at its end may be cut off");
      }
    }
  }
  return { overwritten, exists, written };
}
function codexRulesFiles(given, only) {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx);
  const out = [];
  const scopes = ctx.projectDir ? ["user", "project"] : ["user"];
  for (const scope of scopes) {
    if (only !== undefined && scope !== only)
      continue;
    if (!("error" in loaded) && !loaded.targets[scope].includes("codex"))
      continue;
    const file = join15(rootOf(rootContextOf(ctx, scope), "codex", "rule"), RULES_FILE);
    if (existsSync11(file))
      out.push(file);
  }
  return out;
}
async function diffItems(given, want, opts = {}) {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded)
      return { items: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const sel = opts.scope ?? "all";
    const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
    const scopes = [];
    if (sel === "user" || sel === "all")
      scopes.push(["user", config.user]);
    if ((sel === "project" || sel === "all") && config.project && !targets.projectUnresolved)
      scopes.push(["project", config.project]);
    const out = { items: [], warnings: [] };
    const name = nameKey(want.name);
    const matches = (type, n) => (want.type === undefined || want.type === type) && nameKey(n) === name;
    let known = false;
    for (const [scope, scopeCfg] of scopes) {
      let p;
      const rep = await syncScopeRun(ctx, config, scopeCfg, scope, targets[scope], {}, state, resolveSource, [], undefined, (x) => {
        p = x;
      });
      out.warnings.push(...rep.warnings);
      if (!p)
        continue;
      const planned = new Map(p.plan.map((it) => [it.key, it]));
      const keys = new Set;
      for (const it of p.plan)
        if (matches(it.type, it.name))
          keys.add(it.key);
      for (const key of Object.keys(p.oldLock)) {
        const k = parseLockKey(key);
        if (!planned.has(key) && matches(k.type, itemNameOf(k)))
          keys.add(key);
      }
      if (keys.size > 0 || p.explicit.some((i) => matches(i.type, i.name)))
        known = true;
      const targetDir = targetDirOf(ctx, scope);
      const base = baseOf(ctx, scope);
      for (const key of [...keys].sort()) {
        const entry = p.oldLock[key];
        if (!entry || entry.skipped || entry.block || entry.detached || !p.keepsEdits(key))
          continue;
        const root = p.rootOf(key);
        const it = planned.get(key);
        const own = parseLockKey(key).target;
        const dir = shownPath(base, targetDir, root, parseLockKey(key).type === "skill" ? own : Object.keys(entry.files)[0] ?? own);
        if (!it || it.skipped) {
          if (!holds(localEdits(key, root, entry)))
            continue;
          out.warnings.push(`${key} (${scope} scope) is held (local edits) but ${it ? "renders empty now" : "no longer declared"}: ` + `no render to compare ${dir} with`);
          continue;
        }
        if (heldEdits(key, root, entry, it.output).length === 0)
          continue;
        const rel = (path) => path.startsWith(`${own}/`) ? path.slice(own.length + 1) : basename4(path);
        const parts = [`# ${key} (${scope} scope): a/ is the current render, b/ the files in ${dir}
`];
        for (const d of renderVsDisk(key, root, entry, it.output))
          parts.push(fileDiff(rel(d.path), d.render, d.disk));
        out.items.push({ key, scope, diff: parts.join("") });
      }
    }
    if (!known)
      out.unknown = true;
    return out;
  });
}
function itemNameOf(k) {
  return k.type === "skill" ? k.name : k.name.replace(/\.md$/, "");
}
function itemScopes(config, targets, scope) {
  const sel = scope ?? "all";
  const out = [];
  if (sel === "user" || sel === "all")
    out.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project && !targets.projectUnresolved)
    out.push(["project", config.project]);
  return out;
}
function hermesHomeMoved(ctx, targets, scope, key) {
  return scope === "user" && parseLockKey(key).harness === "hermes" && targets.user.includes("hermes") && !samePath(hermesHomeOf(ctx), recordedHermesHome(ctx));
}
async function discardItems(given, want, opts = {}) {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded)
      return { copies: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const resolveSource = runResolver(cacheRootOf(ctx), ctx.timeoutMs);
    const out = { copies: [], warnings: [] };
    const matches = itemMatcher(want);
    let known = false;
    for (const [scope, scopeCfg] of itemScopes(config, targets, opts.scope)) {
      let p;
      const rep = await syncScopeRun(ctx, config, scopeCfg, scope, targets[scope], {}, state, resolveSource, [], undefined, (x) => {
        p = x;
      });
      out.warnings.push(...rep.warnings);
      if (!p)
        continue;
      const pv = p;
      const { keys, declared } = itemKeys(pv, matches);
      if (keys.length > 0 || declared)
        known = true;
      const planned = new Map(pv.plan.map((it) => [it.key, it]));
      const targetDir = targetDirOf(ctx, scope);
      const base = baseOf(ctx, scope);
      const take = new Set;
      const copies = [];
      for (const key of keys) {
        if (opts.target !== undefined && parseLockKey(key).harness !== opts.target)
          continue;
        const entry = pv.oldLock[key];
        const it = planned.get(key);
        const kept = pv.keep.includes(key);
        const copy = { key, scope, outcome: "nothing" };
        copies.push(copy);
        if (!entry)
          continue;
        const root = pv.rootOf(key);
        let edits = [];
        if (!entry.detached) {
          if (!pv.keepsEdits(key))
            continue;
          if (kept) {
            if (holds(localEdits(key, root, entry)))
              copy.outcome = "no-render";
            continue;
          }
          edits = wouldHold(key, root, entry, it && !it.skipped ? it.output : undefined);
          if (edits.length === 0)
            continue;
        } else if (!it) {
          if (kept)
            copy.outcome = "no-render";
          continue;
        }
        if (hermesHomeMoved(ctx, targets, scope, key)) {
          copy.outcome = "hermes-home-moved";
          continue;
        }
        const output = it && !it.skipped ? it.output : new Map;
        if (entry.detached)
          copy.outcome = it?.skipped ? "reattached-empty" : "reattached";
        else if (!it || it.skipped) {
          copy.outcome = "removed";
          copy.removal = it ? "renders-empty" : "undeclared";
        } else {
          const files = Object.keys(entry.files);
          const gone = new Set(edits.filter((e) => e.change === "deleted").map((e) => e.path));
          copy.outcome = files.length > 0 && files.every((f) => gone.has(f)) ? "reinstalled" : "discarded";
        }
        const lacks = localEdits(key, root, entry.detached ? { ...entry, files: {} } : entry).filter((e) => e.change === "added" && !output.has(e.path)).map((e) => shownPath(base, targetDir, root, e.path));
        if (lacks.length > 0 && copy.outcome !== "reattached-empty")
          copy.kept = lacks;
        take.add(key);
      }
      out.copies.push(...copies);
      if (take.size === 0)
        continue;
      const result = apply(pv.plan.filter((it) => take.has(it.key)), {
        targetDir,
        force: true,
        keep: Object.keys(pv.oldLock).filter((key) => !take.has(key)),
        rootOf: pv.rootOf,
        reattach: (key) => take.has(key)
      });
      for (const c of result.conflicts) {
        const copy = copies.find((x) => x.key === c.key);
        copy.outcome = "blocked";
        delete copy.kept;
        (copy.blockedBy ??= []).push(shownPath(base, targetDir, pv.rootOf(c.key), c.path));
      }
      const lockPath = join15(targetDir, "skilletor.lock.json");
      const marks = state.held(lockPath);
      for (const copy of copies)
        if (take.has(copy.key) && copy.outcome !== "blocked")
          delete marks[copy.key];
      state.putHeld(lockPath, marks);
    }
    if (!known)
      out.unknown = true;
    return out;
  });
}
async function detachItems(given, want, opts = {}) {
  return withSyncLock(given, async (state) => {
    const ctx = scoped(given);
    const loaded = loadWithTargets(ctx, opts.scope !== "user");
    if ("error" in loaded)
      return { copies: [], warnings: [], error: loaded.error };
    const { config, targets } = loaded;
    const out = { copies: [], warnings: [] };
    const matches = itemMatcher(want);
    let known = false;
    for (const [scope, scopeCfg] of itemScopes(config, targets, opts.scope)) {
      const lockPath = join15(targetDirOf(ctx, scope), "skilletor.lock.json");
      const lock = readLock(lockPath);
      const active = targets[scope];
      const explicit = scopeCfg.install.filter((i) => matches(i.type, i.name));
      const rows = new Set(explicit.flatMap((i) => i.into === "plugin" ? [pluginKey(i.target)] : receivers(active, i.type, scope).map((h) => lockKey(h, i.target))));
      const keys = new Set(rows);
      for (const key of Object.keys(lock)) {
        const k = parseLockKey(key);
        if (matches(k.type, itemNameOf(k)))
          keys.add(key);
      }
      if (keys.size > 0 || explicit.length > 0)
        known = true;
      let changed = false;
      const marks = state.held(lockPath);
      for (const key of [...keys].sort()) {
        const k = parseLockKey(key);
        if (opts.target !== undefined && k.harness !== opts.target)
          continue;
        const entry = lock[key];
        const copy = { key, scope, outcome: "detached" };
        out.copies.push(copy);
        if (isPluginKey(key))
          copy.outcome = "plugin";
        else if (!entry || entry.skipped)
          copy.outcome = "not-installed";
        else if (entry.block)
          copy.outcome = "section";
        else if (entry.detached)
          copy.outcome = "already";
        else if (hermesHomeMoved(ctx, targets, scope, key))
          copy.outcome = "hermes-home-moved";
        else {
          const declared = rows.has(key) || k.harness !== undefined && active.includes(k.harness) && coverOf(scopeCfg, k, entry).length > 0;
          if (declared) {
            const next = { source: entry.source, version: entry.version, files: {}, detached: true };
            if (entry.via)
              next.via = entry.via;
            lock[key] = next;
          } else {
            delete lock[key];
            copy.outcome = "released";
          }
          delete marks[key];
          changed = true;
        }
      }
      if (changed) {
        writeLock(lockPath, lock);
        state.putHeld(lockPath, marks);
      }
    }
    if (!known)
      out.unknown = true;
    return out;
  });
}
function itemMatcher(want) {
  const name = nameKey(want.name);
  return (type, n) => (want.type === undefined || want.type === type) && nameKey(n) === name;
}
function itemKeys(p, matches) {
  const keys = new Set;
  for (const it of p.plan)
    if (matches(it.type, it.name))
      keys.add(it.key);
  for (const key of Object.keys(p.oldLock)) {
    const k = parseLockKey(key);
    if (matches(k.type, itemNameOf(k)))
      keys.add(key);
  }
  return { keys: [...keys].sort(), declared: p.explicit.some((i) => matches(i.type, i.name)) };
}
function fileDiff(rel, render, disk) {
  const from = render === undefined ? "/dev/null" : `a/${rel}`;
  const to = disk === undefined ? "/dev/null" : `b/${rel}`;
  const text = (b) => b === undefined ? "" : textOf(b);
  const a = text(render);
  const b = text(disk);
  if (a === undefined || b === undefined)
    return `Binary files ${from} and ${to} differ
`;
  const [renderEnds, diskEnds] = [lineEnds(a), lineEnds(b)];
  if (!renderEnds || !diskEnds || renderEnds === diskEnds)
    return unifiedDiff(a, b, from, to);
  const lf = (t) => t.replaceAll(`\r
`, `
`);
  return `# ${rel}: line ends are ${diskEnds} on disk, ${renderEnds} in the render
` + unifiedDiff(lf(a), lf(b), from, to);
}
function lineEnds(text) {
  if (!text.includes(`
`))
    return;
  if (!text.includes("\r"))
    return "LF";
  return /(?<!\r)\n/.test(text) ? undefined : "CRLF";
}
function textOf(b) {
  if (b.includes(0))
    return;
  try {
    return new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(b);
  } catch {
    return;
  }
}
function collectSources(collect, ctx, sources, resolved, catalogs, rep) {
  for (const [name, r] of resolved) {
    const src = sources.get(name);
    let backend = r?.backend;
    if (!backend && src) {
      try {
        backend = resolveBackend(src, ctx.home);
      } catch {}
    }
    const info = { name, state: "failed" };
    if (!src)
      info.state = "unknown";
    else if (r && catalogs.get(name) !== null)
      info.state = "resolved";
    else if (!r && rep.trustRequests.some((t) => t.name === name))
      info.state = "untrusted";
    if (backend) {
      info.backend = backend;
      if (backend.kind === "git")
        info.cache = gitCacheName(backend.address, backend.ref);
      if (backend.kind === "url")
        info.cache = urlCacheName(backend.address);
    }
    if (r) {
      info.dir = r.dir;
      info.version = r.version;
    }
    collect.sources.push(info);
  }
}
var DRIFT_FIELD = { targets: "targetsChanged", layout: "layoutChanged", declared: "declaredChanged" };
async function check(given, opts = {}) {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded)
    return { changed: false, sources: [], warnings: [], error: loaded.error };
  const { config, targets } = loaded;
  const state = new State(ctx.stateRoot, { readOnce: true });
  const cacheRoot = cacheRootOf(ctx);
  const sel = opts.scope ?? "all";
  const out = { changed: false, sources: [], warnings: [] };
  const scopes = [];
  if (sel === "user" || sel === "all")
    scopes.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project)
    scopes.push(["project", config.project]);
  if (targets.projectUnresolved && scopes.some(([scope]) => scope === "project"))
    out.warnings.push(...targets.warnings);
  const answers = new Map;
  const ask = limited(CHECK_CONCURRENCY);
  const asks = [];
  const warned = new Set;
  for (const [scope, scopeCfg] of scopes) {
    if (scope === "project" && targets.projectUnresolved)
      continue;
    const lockPath = join15(targetDirOf(ctx, scope), "skilletor.lock.json");
    const oldLock = readLock(lockPath);
    const sources = sourcesOf(config, scope);
    const trust = new Map;
    const trusted = (name) => {
      if (!trust.has(name)) {
        const src = sources.get(name);
        let ok = false;
        try {
          ok = src !== undefined && state.isTrusted(name, resolveBackend(src, ctx.home));
        } catch {}
        trust.set(name, ok);
      }
      return trust.get(name);
    };
    const unreached = new Set(state.unreached(lockPath));
    const read = state.sourcesRead(lockPath);
    const marks = Object.keys(state.held(lockPath)).filter((key) => Object.hasOwn(oldLock, key));
    const drifts = scopeDrift(ctx, config, scope, targets[scope], oldLock);
    const held = new Set(marks.filter((key) => stillEdited(ctx, scope, targets[scope], key, oldLock[key])));
    for (const key of marks) {
      if (held.has(key))
        continue;
      const orphan = drifts.some((d) => d.id === `orphan:${key}`);
      drifts.push({ kind: "declared", id: `unheld:${key}`, sources: orphan ? [] : [oldLock[key].source], key });
    }
    const open = drifts.filter((d) => !unreached.has(d.id) && d.sources.every(trusted) && !(d.key !== undefined && held.has(d.key)));
    for (const kind of ["targets", "layout", "declared"]) {
      if (!open.some((d) => d.kind === kind))
        continue;
      out.changed = true;
      (out[DRIFT_FIELD[kind]] ??= []).push(scope);
    }
    if (renderSources(scopeCfg, oldLock).some(trusted) && state.renderInputs(lockPath) !== renderInputsHash(renderInputsOf(ctx, scope, scopeCfg))) {
      out.changed = true;
      (out.varsChanged ??= []).push(scope);
    }
    const viaSources = Object.values(oldLock).flatMap((e) => e.via?.length ? [e.source] : []);
    for (const name of new Set([...scopeSources(scopeCfg), ...viaSources])) {
      const src = sources.get(name);
      if (!src)
        continue;
      let remote;
      try {
        const backend = resolveBackend(src, ctx.home);
        remote = backendKey(backend);
        if (!state.isTrusted(name, backend)) {
          (out.trustRequests ??= []).push({ scope, ...trustRequestOf(name, backend) });
          continue;
        }
        if (opts.local)
          continue;
        const version = checkedVersion(read[name], backend, oldLock, name);
        const asked = JSON.stringify([remote, version ?? null]);
        let answer = answers.get(asked);
        if (!answer) {
          answers.set(asked, answer = ask(() => makeBackend(backend, cacheRoot, ctx.timeoutMs).check(version)));
          answer.catch(() => {});
        }
        asks.push({ name, scope, remote, answer });
      } catch (err) {
        asks.push({ name, scope, remote, error: err });
      }
    }
  }
  for (const { name, scope, remote, answer, error } of asks) {
    try {
      if (!answer)
        throw error;
      const changed = await answer;
      out.sources.push({ name, scope, changed });
      if (changed)
        out.changed = true;
    } catch (err) {
      const warning = `source ${name}: ${err.message}`;
      const once = JSON.stringify([remote ?? null, warning]);
      if (!warned.has(once))
        out.warnings.push(warning);
      warned.add(once);
    }
  }
  return out;
}
function stillEdited(ctx, scope, harnesses, key, entry) {
  const rc = rootContextOf(ctx, scope);
  if (scope === "user" && !harnesses.includes("hermes"))
    rc.hermesHome = recordedHermesHome(ctx);
  try {
    return holds(localEdits(key, rootOfKey(rc, key) ?? targetDirOf(ctx, scope), entry));
  } catch {
    return true;
  }
}
var CHECK_CONCURRENCY = 8;
function limited(max) {
  let running = 0;
  const waiting = [];
  return async (task) => {
    if (running < max)
      running++;
    else
      await new Promise((go) => waiting.push(go));
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next)
        next();
      else
        running--;
    }
  };
}
var SKILL_GITIGNORE_HASH = hashBuffer(Buffer.from(SKILL_GITIGNORE, "utf8"));
function scopeDrift(ctx, config, scope, harnesses, lock, servedBy) {
  const scopeCfg = config[scope];
  const out = [];
  for (const g of targetGaps(Object.keys(lock), harnesses, scope)) {
    const source = lock[g.key].source;
    out.push(g.missing === undefined ? { kind: "targets", id: `orphan:${g.key}`, sources: [], key: g.key } : { kind: "targets", id: `missing:${g.missing}@${source}`, sources: [source] });
  }
  if (scope === "user" && harnesses.includes("hermes")) {
    const home = hermesHomeOf(ctx);
    if (!samePath(home, recordedHermesHome(ctx)))
      out.push({ kind: "targets", id: `hermes-home:${home}`, sources: [] });
  }
  if (claudeSettingsPlan(ctx, config, scope, harnesses, lock)?.next !== undefined) {
    out.push({ kind: "layout", id: "layout:claude-settings", sources: [] });
  }
  return [...out, ...layoutDrift(ctx, scope, scopeCfg, lock), ...declaredDrift(scopeCfg, scope, harnesses, lock, servedBy)];
}
function moveHermesHome(ctx, state, targetDir, rc, harnesses, warnings, keepEdits) {
  if (!harnesses.includes("hermes"))
    return;
  const previous = recordedHermesHome(ctx);
  const current = hermesHomeOf(ctx);
  if (samePath(previous, current))
    return;
  const lockPath = join15(targetDir, "skilletor.lock.json");
  const lock = readLock(lockPath);
  const moved = Object.keys(lock).filter((key) => parseLockKey(key).harness === "hermes");
  if (moved.length > 0) {
    const old = { ...rc, hermesHome: previous };
    const rootOfOld = (key) => rootOfKey(old, key) ?? targetDir;
    const edited = keepEdits ? moved.filter((key) => {
      const e = lock[key];
      return !e.skipped && !e.block && holds(localEdits(key, rootOfOld(key), e));
    }) : [];
    apply([], {
      targetDir,
      keep: Object.keys(lock).filter((key) => !moved.includes(key) || edited.includes(key)),
      rootOf: rootOfOld
    });
    if (edited.length > 0) {
      const left = readLock(lockPath);
      for (const key of edited)
        delete left[key];
      writeLock(lockPath, left);
    }
    const detached = moved.filter((key) => lock[key].detached).length;
    const removed = moved.length - edited.length - detached;
    const parts = [
      ...removed > 0 ? [`${removed} item(s) removed from the old home`] : [],
      ...edited.length > 0 ? [`${edited.length} item(s) with local edits left there as they are (${edited.join(", ")})`] : [],
      ...detached > 0 ? [`${detached} detached item(s) left there as they are`] : []
    ];
    warnings.push(`Hermes home changed from ${previous} to ${current}: ${parts.join(", ")}; what is declared installs anew under the new one`);
  }
  state.putHermesHome(samePath(current, hermesDefaultOf(ctx)) ? undefined : current);
}
function layoutDrift(ctx, scope, scopeCfg, lock) {
  const gitignoreOn = scopeCfg.gitignore !== false;
  const out = [];
  for (const [key, entry] of Object.entries(lock)) {
    const k = parseLockKey(key);
    const files = Object.keys(entry.files ?? {});
    if (!k.harness || !supports(k.harness, k.type) || entry.skipped || entry.block || files.length === 0)
      continue;
    const drift = (what) => out.push({ kind: "layout", id: `layout:${key}:${what}`, sources: [entry.source], key });
    if (lacksLocalPrefix(k.harness, k.type, files))
      drift("local");
    if (k.type === "skill" && entry.files[skillGitignorePath(k.name)] === SKILL_GITIGNORE_HASH !== gitignoreOn) {
      drift(gitignoreOn ? "gitignore" : "no-gitignore");
    }
  }
  const inUse = scope === "project" && projectInUse(targetDirOf(ctx, scope), lock);
  if (scope === "project" && !inUse && allRoots(rootContextOf(ctx, scope)).some((dir) => hasBlock(dir))) {
    out.push({ kind: "layout", id: "layout:unused-project", sources: [] });
  }
  if (scope === "project") {
    const rc = rootContextOf(ctx, scope);
    const want = gitignoreOn && inUse ? worktreeIncludeEntries(rc) : [];
    const have = blockEntries(join15(rc.base, WORKTREE_INCLUDE));
    if (have.join(`
`) !== want.join(`
`) && (have.length > 0 || Object.keys(lock).length > 0)) {
      out.push({ kind: "layout", id: "layout:worktreeinclude", sources: [] });
    }
  }
  return out;
}
function declaredDrift(scopeCfg, scope, harnesses, lock, servedBy) {
  const out = [];
  const drift = (id, sources, key) => out.push(key === undefined ? { kind: "declared", id, sources } : { kind: "declared", id, sources, key });
  const explicit = new Set;
  const plugin = new Set;
  for (const item of scopeCfg.install) {
    if (item.into === "plugin") {
      const key = pluginKey(item.target);
      plugin.add(key);
      if (lock[key]?.source !== item.source)
        drift(`missing:${key}@${item.source}`, [item.source], key);
      continue;
    }
    explicit.add(item.target);
    for (const h of receivers(harnesses, item.type, scope)) {
      const key = lockKey(h, item.target);
      if (lock[key]?.source !== item.source)
        drift(`missing:${key}@${item.source}`, [item.source], key);
    }
  }
  const covered = new Set;
  for (const [key, entry] of Object.entries(lock)) {
    if (isPluginKey(key) && scope === "project") {
      if (!plugin.has(key))
        drift(`orphan:${key}`, [], key);
      if (entry.partial)
        drift(`partial:${key}`, [entry.source], key);
      continue;
    }
    const k = parseLockKey(key);
    if (!k.harness || !receivers(harnesses, k.type, scope).includes(k.harness))
      continue;
    const by = coverOf(scopeCfg, k, entry);
    for (const c of by)
      covered.add(c);
    if (by.length === 0 && !explicit.has(k.target))
      drift(`orphan:${key}`, [], key);
    if (entry.partial)
      drift(`partial:${key}`, [entry.source], key);
  }
  for (const w of scopeCfg.wildcards)
    if (!covered.has(w))
      drift(`wildcard:${w.type}:${w.raw}`, [w.source]);
  for (const b of scopeCfg.bundles) {
    const label = bundleLabel(b);
    if (!covered.has(b))
      drift(label, [b.source, ...servedBy?.get(label) ?? []]);
  }
  return out;
}
function coverOf(scopeCfg, k, entry) {
  return [
    ...scopeCfg.bundles.filter((b) => entry.via?.includes(bundleLabel(b))),
    ...scopeCfg.wildcards.filter((x) => x.source === entry.source && x.type === k.type && matchesPattern(x.pattern, k.name))
  ];
}
function status(given, opts = {}) {
  const ctx = scoped(given);
  const loaded = loadWithTargets(ctx, opts.scope !== "user");
  if ("error" in loaded)
    return { scopes: [], error: loaded.error };
  const { config, targets } = loaded;
  const state = new State(ctx.stateRoot);
  const sel = opts.scope ?? "all";
  const scopes = [];
  if (sel === "user" || sel === "all")
    scopes.push(["user", config.user]);
  if ((sel === "project" || sel === "all") && config.project)
    scopes.push(["project", config.project]);
  const out = { scopes: [] };
  if (targets.projectUnresolved && scopes.some(([scope]) => scope === "project"))
    out.warnings = [...targets.warnings];
  if (sel !== "user" && projectIsHome(given))
    out.projectIsHome = true;
  for (const [scope, scopeCfg] of scopes) {
    const lock = readLock(join15(targetDirOf(ctx, scope), "skilletor.lock.json"));
    const active = targets[scope];
    const rows = scopeCfg.install.flatMap((i) => i.into === "plugin" ? [{ key: pluginKey(i.target), source: i.source }] : receivers(active, i.type, scope).map((h) => ({ key: lockKey(h, i.target), source: i.source })));
    const declaredKeys = new Set(rows.map((r) => r.key));
    const sourceVersions = {};
    for (const entry of Object.values(lock))
      if (!entry.detached)
        sourceVersions[entry.source] = entry.version;
    const trustRequests = [];
    const sources = sourcesOf(config, scope);
    for (const name of scopeSources(scopeCfg)) {
      const src = sources.get(name);
      if (!src)
        continue;
      const backend = resolveBackend(src, ctx.home);
      if (!state.isTrusted(name, backend))
        trustRequests.push(trustRequestOf(name, backend));
    }
    const declared = rows.map((i) => {
      const entry = lock[i.key];
      const d = {
        key: i.key,
        source: i.source,
        installed: entry !== undefined && !entry.skipped && !entry.detached
      };
      if (entry?.skipped)
        d.skipped = entry.skipped;
      if (entry?.detached)
        d.detached = true;
      if (entry?.partial)
        d.partial = true;
      return d;
    });
    const via = new Map;
    const orphans = [];
    for (const [key, entry] of Object.entries(lock)) {
      if (declaredKeys.has(key))
        continue;
      const k = parseLockKey(key);
      const covering = k.harness && active.includes(k.harness) ? coverOf(scopeCfg, k, entry) : [];
      const first = covering[0];
      if (!first) {
        orphans.push(key);
        continue;
      }
      const label = "pattern" in first ? first.raw : bundleLabel(first);
      if (entry.skipped) {
        declared.push({ key, source: entry.source, installed: false, via: label, skipped: entry.skipped });
        continue;
      }
      if (entry.detached) {
        declared.push({ key, source: entry.source, installed: false, via: label, detached: true });
        continue;
      }
      const d = { key, source: entry.source, installed: true, via: label };
      if (entry.partial)
        d.partial = true;
      declared.push(d);
      for (const c of covering)
        via.set(c, (via.get(c) ?? new Set).add(k.target));
    }
    const installed = new Set(declared.filter((d) => d.installed).map((d) => d.key));
    const missing = new Map(skillsOf(ctx, scope, lock, installed).map((b) => [b.key, b.missing]));
    for (const d of declared)
      if (missing.has(d.key))
        d.skillsMissing = missing.get(d.key);
    const edits = heldOf(ctx, scope, scopeCfg, lock);
    out.scopes.push({
      scope,
      targets: active,
      declared,
      orphans,
      wildcards: scopeCfg.wildcards.map((w) => ({
        type: w.type,
        source: w.source,
        entry: w.raw,
        installed: via.get(w)?.size ?? 0
      })),
      bundles: scopeCfg.bundles.map((b) => ({
        name: b.name,
        source: b.source,
        entry: b.raw,
        installed: via.get(b)?.size ?? 0
      })),
      trustRequests,
      sourceVersions,
      ...edits
    });
  }
  const trust = hookTrustWarning(ctx, targets);
  if (trust)
    (out.warnings ??= []).push(trust);
  return out;
}

// src/commands.ts
import { dirname as dirname6, join as join16 } from "path";

// src/probe.ts
import { spawn } from "child_process";
import { statSync as statSync6 } from "fs";
import { fileURLToPath } from "url";
function makeProbe(timeoutMs = 5000, endGit = END_TREE ? endTree : undefined) {
  return async (baseUrl) => {
    try {
      if (await gitAnswers(baseUrl, timeoutMs, endGit))
        return { git: true };
    } catch {}
    if (await headOk(`${baseUrl}.tar.gz`, timeoutMs))
      return { tarball: true };
    return {};
  };
}
function gitAnswers(url, timeoutMs, endGit) {
  return new Promise((done, fail) => {
    const child = spawn("git", ["ls-remote", "--", url], {
      stdio: "ignore",
      ...endGit ? {} : { timeout: timeoutMs },
      windowsHide: true,
      env: gitEnv()
    });
    const timer = endGit && setTimeout(() => endGit(child), timeoutMs);
    child.on("error", (err) => {
      clearTimeout(timer);
      fail(err);
    });
    child.on("exit", (code) => {
      clearTimeout(timer);
      done(code === 0);
    });
  });
}
async function headOk(url, timeoutMs) {
  try {
    if (url.startsWith("file:"))
      return statSync6(fileURLToPath(url)).isFile();
    const r = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(timeoutMs) });
    return r.ok;
  } catch {
    return false;
  }
}

// src/commands.ts
class CommandError extends Error {
  name = "CommandError";
}
function lineError(line) {
  return new CommandError(displaySafe(line));
}
function projectRoot(ctx) {
  const dir = projectDirOf(ctx);
  if (dir)
    return dir;
  throw new CommandError(ctx.projectDir ? `no project scope: the project directory is the home directory (${ctx.home}); ` + "run from a project, pass --project-dir, or drop --project to edit the user config" : "no project scope: no project directory");
}
function configPath(ctx, project) {
  const root = project ? join16(projectRoot(ctx), ".claude") : claudeConfigDirOf(ctx.home, ctx.claudeConfigDir);
  return join16(root, "skilletor.json");
}
function load(ctx) {
  return loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx) });
}
var TYPE_DIR2 = { skill: "skills", agent: "agents", rule: "rules" };
async function cmdAdd(ctx, args) {
  if (args.name !== undefined && !isSourceName(args.name)) {
    throw lineError(`source name ${JSON.stringify(args.name)} is not valid (${SOURCE_NAME_RULE}); nothing was changed`);
  }
  const path = configPath(ctx, Boolean(args.project));
  const resolved = await resolveSpecProbing(args.spec, ctx.probe ?? makeProbe()).catch((err) => {
    throw err instanceof SpecError ? new SpecError(displaySafe(err.message)) : err;
  });
  const name = args.name ?? resolved.derivedName;
  let def = resolved.kind === "git" ? { git: resolved.value } : resolved.kind === "url" ? { url: resolved.value } : { local: resolved.value };
  if (resolved.ref !== undefined)
    def.ref = resolved.ref;
  const given = args.paths ?? [];
  const pathFlags = given.map((p) => ` --path ${p}`).join("");
  if (given.length > 0 && resolved.path !== undefined) {
    throw lineError(`cannot add ${args.spec} with --path: the link already names the directory ${JSON.stringify(resolved.path)}; ` + `nothing was changed. Give the directories either in the link or with --path beside a link to the ` + `repository or its ref.`);
  }
  const wanted = resolved.path ?? (given.length === 0 ? undefined : given.length === 1 ? given[0] : [...given]);
  if (wanted !== undefined)
    def.path = wanted;
  const invalid = loadRefusal(name, def);
  if (invalid !== undefined)
    throw lineError(`cannot add ${args.spec}: ${invalid}; nothing was changed`);
  const existing = sourceEntry(path, name);
  const kept = existing !== undefined;
  if (kept) {
    const flag = args.project ? " --project" : "";
    const again = `${args.spec}${pathFlags}${flag}`;
    if (!sameAddress(ctx, name, existing, resolved)) {
      throw lineError(`source "${name}" in ${path} is ${addressText(existing)}, not ${resolved.kind} ${resolved.value}; ` + `nothing was changed. Add it under another name (skilletor add <name> ${again}) ` + `or remove the source first (skilletor source remove ${name}${flag}).`);
    }
    const has = existing.ref;
    if (resolved.ref !== undefined && has !== resolved.ref) {
      throw lineError(`source "${name}" in ${path} is ${addressText(existing)} ` + `${has === undefined || has === null ? "with no ref" : `with ref ${JSON.stringify(has)}`}, not ref ${JSON.stringify(resolved.ref)}; ` + `nothing was changed. Set its "ref" by hand, add it under another name (skilletor add <name> ${again}) ` + `or remove the source first (skilletor source remove ${name}${flag}).`);
    }
    const lies = existing.path;
    if (wanted !== undefined && !samePaths(lies, wanted)) {
      throw lineError(`source "${name}" in ${path} is ${addressText(existing)} ` + `${lies === undefined ? "with no path" : `with path ${JSON.stringify(lies)}`}, not path ${JSON.stringify(wanted)}; ` + `nothing was changed. Set its "path" by hand, add it under another name (skilletor add <name> ${again}) ` + `or remove the source first (skilletor source remove ${name}${flag}).`);
    }
    const refused = loadRefusal(name, existing, path);
    if (refused !== undefined) {
      throw lineError(`cannot add ${args.spec}: ${refused}; nothing was changed. Source "${name}" there already has this address: ` + `fix its entry by hand, or remove it (skilletor source remove ${name}${flag}).`);
    }
    def = entryDef(existing);
  } else {
    addSource(path, name, def);
  }
  trustDef(ctx, name, def);
  const report = await sync(ctx);
  return { name, def, kept, report };
}
var DEF_KEYS = ["git", "ref", "url", "local", "path"];
var ADDRESS_KEYS = ["git", "url", "local"];
function samePaths(entry, wanted) {
  const dirs = (value) => {
    if (typeof value !== "string" && !(Array.isArray(value) && value.length > 0))
      return;
    const out = new Set;
    for (const p of pathList(value)) {
      const s = typeof p === "string" ? innerSegments(p) : "root";
      if (typeof s === "string")
        return;
      out.add(s.join("/"));
    }
    return [...out].sort().join(`
`);
  };
  const mine = dirs(entry);
  return mine !== undefined && mine === dirs(wanted);
}
function loadRefusal(name, def, file) {
  try {
    sourceFields(def, `${file === undefined ? "" : `${file}: `}sources.${name}`);
    return;
  } catch (err) {
    if (err instanceof ConfigError)
      return err.message;
    throw err;
  }
}
function sameAddress(ctx, name, entry, resolved) {
  if (entry === null || typeof entry !== "object")
    return false;
  const field = entry[resolved.kind];
  if (typeof field !== "string")
    return false;
  if (resolved.kind !== "local")
    return sameIdentity(field, resolved.value);
  const dir = (local) => resolveBackend({ name, local, origins: {} }, ctx.home).address;
  return dir(field) === dir(resolved.value);
}
function addressText(entry) {
  const e = entry !== null && typeof entry === "object" ? entry : {};
  const parts = Object.entries(e).filter(([k, v]) => ADDRESS_KEYS.includes(k) && typeof v === "string");
  return parts.length ? parts.map(([k, v]) => `${k} ${v}`).join(", ") : JSON.stringify(entry);
}
function entryDef(entry) {
  return Object.fromEntries(Object.entries(entry).filter(([k, v]) => DEF_KEYS.includes(k) && (typeof v === "string" || k === "path")));
}
function cmdSourceList(ctx) {
  const config = load(ctx);
  const root = projectDirOf(ctx);
  const local = root ? join16(root, ".claude", "skilletor.local.json") : undefined;
  return [...config.sources.values()].map((s) => {
    const backend = resolveBackend(s, ctx.home);
    const entry = backend.origin === "user" && local ? sourceEntry(local, s.name) : undefined;
    const fromLocal = entry !== null && typeof entry === "object" && entry[backend.kind] !== undefined;
    return { name: s.name, def: pickDef(s), origin: fromLocal ? "local" : backend.origin };
  });
}
function pickDef(s) {
  const def = {};
  if (s.git)
    def.git = s.git;
  if (s.ref)
    def.ref = s.ref;
  if (s.url)
    def.url = s.url;
  if (s.local)
    def.local = s.local;
  if (s.path !== undefined)
    def.path = s.path;
  return def;
}
async function cmdSourceRemove(ctx, args) {
  const project = Boolean(args.project);
  const path = configPath(ctx, project);
  if (sourceEntry(path, args.name) === undefined) {
    throw lineError(`source "${args.name}" is not declared in the ${project ? "project" : "user"} config (${path})` + sourceElsewhere(ctx, args.name, project));
  }
  const stranded = strandedOverrides(ctx, args.name, project);
  if (stranded !== undefined)
    throw lineError(stranded);
  const config = removalConfig(ctx, path, args.name);
  const inUse = usedSources(config).has(args.name);
  if (inUse && !args.force) {
    throw lineError(`source "${args.name}" still has installed items; use --force to remove anyway`);
  }
  removeSource(path, args.name);
  return sync(ctx);
}
function removalConfig(ctx, path, name) {
  try {
    return load(ctx);
  } catch (err) {
    if (!(err instanceof ConfigError))
      throw err;
    return loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx), unchecked: { path, name } });
  }
}
function givesBackend(entry) {
  return entry !== null && typeof entry === "object" && ADDRESS_KEYS.some((k) => entry[k] !== undefined);
}
function strandedOverrides(ctx, name, project) {
  const path = configPath(ctx, project);
  if (!givesBackend(sourceEntry(path, name)))
    return;
  const root = projectDirOf(ctx);
  if (!root)
    return;
  const local = join16(root, ".claude", "skilletor.local.json");
  const others = [
    {
      path: configPath(ctx, !project),
      shown: `the ${project ? "user" : "project"} config (${configPath(ctx, !project)})`,
      way: `skilletor source remove ${name}${project ? "" : " --project"}`
    },
    { path: local, shown: local, way: `edit ${local} by hand` }
  ].map((o) => ({ ...o, entry: sourceEntry(o.path, name) })).filter((o) => o.entry !== undefined);
  if (others.length === 0 || others.some((o) => givesBackend(o.entry)))
    return;
  const many = others.length > 1;
  return `source "${name}" in the ${project ? "project" : "user"} config (${path}) gives its only "git", "url" or "local", ` + `and the ${many ? "entries" : "entry"} in ${others.map((o) => o.shown).join(" and ")} ${many ? "have" : "has"} none: ` + `config load would refuse ${many ? "those entries" : "that entry"} once this one is gone. ` + `Remove ${many ? "those entries" : "that entry"} first (${others.map((o) => o.way).join("; ")}), ` + `or give ${many ? "one of them" : "it"} a "git", "url" or "local" of its own; nothing was changed.`;
}
function sourceElsewhere(ctx, name, project) {
  const root = projectDirOf(ctx);
  if (!root)
    return "; it is not a configured source";
  const local = join16(root, ".claude", "skilletor.local.json");
  const hits = [];
  if (sourceEntry(configPath(ctx, !project), name) !== undefined) {
    hits.push(project ? "the user config declares it (run without --project)" : "the project config declares it (use --project)");
  }
  if (sourceEntry(local, name) !== undefined)
    hits.push(`${local} declares it (edit that file by hand)`);
  return `; ${hits.length ? hits.join("; ") : "it is not a configured source"}`;
}
async function cmdAvailable(ctx, args = {}) {
  const config = load(ctx);
  const installedKeys = installedSet(ctx, config);
  const declaredBundles = new Set([...config.user.bundles, ...config.project?.bundles ?? []].map(bundleLabel));
  const names = args.source ? [args.source] : [...config.sources.keys()];
  return withSyncLock(ctx, (state) => listAvailable(ctx, config, state, names, installedKeys, declaredBundles));
}
async function listAvailable(ctx, config, state, names, installedKeys, declaredBundles) {
  const out = [];
  for (const name of names) {
    const src = config.userSources.get(name) ?? config.sources.get(name);
    if (!src)
      throw lineError(`unknown source: ${name}`);
    const backend = resolveBackend(src, ctx.home);
    if (!state.isTrusted(name, backend))
      continue;
    const loc = await makeBackend(backend, cacheRootOf(ctx)).resolve();
    const cat = scan2(loc.dir, backend.path);
    for (const item of cat.items) {
      const entry = {
        type: item.type,
        name: item.name,
        description: item.description,
        source: name,
        installed: installedKeys.has(installedKey(`${TYPE_DIR2[item.type]}/${item.name}`, name))
      };
      if (item.error !== undefined)
        entry.error = item.error;
      out.push(entry);
    }
    for (const b of cat.bundles) {
      const entry = {
        type: "bundle",
        name: b.name,
        description: b.def?.description,
        source: name,
        installed: declaredBundles.has(bundleLabel({ name: b.name, source: name }))
      };
      try {
        const e = expandBundle(cat, b.name);
        entry.members = [...e.items.map((m) => `${m.type}:${m.name}`), ...e.foreign.map((f) => `${f.type}:${f.entry}`)].sort();
        entry.vars = b.def.vars;
      } catch (err) {
        if (!(err instanceof BundleError))
          throw err;
        entry.error = err.message;
      }
      out.push(entry);
    }
  }
  return out;
}
async function cmdInstall(ctx, args) {
  const path = configPath(ctx, Boolean(args.project));
  const config = load(ctx);
  const state = new State(ctx.stateRoot);
  const catalogs = new Map;
  const sources = sourcesOf(config, args.project ? "project" : "user");
  const catalogOf = async (source, backend) => {
    let cat = catalogs.get(source);
    if (!cat) {
      cat = scan2((await makeBackend(backend, cacheRootOf(ctx)).resolve()).dir, backend.path);
      catalogs.set(source, cat);
    }
    return cat;
  };
  const edits = [];
  const bundles = [];
  const planItem = async (spec) => {
    const { type: explicitType, bundle, name, source } = parseItemSpec(spec);
    const src = sources.get(source);
    if (!src) {
      const hint = !args.project && config.sources.has(source) ? " in the user config (a project declares it: use --project)" : "";
      throw lineError(`unknown source: ${source}${hint}`);
    }
    const backend = resolveBackend(src, ctx.home);
    if (!state.isTrusted(source, backend)) {
      throw new CommandError(`source "${source}" is not trusted; run: skilletor trust ${source}`);
    }
    if (name.includes(WILDCARD)) {
      edits.push(() => addInstallEntry(path, explicitType, `${name}@${source}`));
      return;
    }
    const cat = await catalogOf(source, backend);
    const hasBundle = cat.bundles.some((b) => b.name === name);
    const matches = bundle ? [] : cat.items.filter((i) => i.name === name && (!explicitType || i.type === explicitType));
    if (bundle || !explicitType && hasBundle && matches.length === 0) {
      bundles.push({ name, foreign: checkBundle(cat, name, source) });
      edits.push(() => addBundleEntry(path, `${name}@${source}`));
      return;
    }
    if (matches.length === 0) {
      const suggestions = cat.items.map((i) => `${i.type}:${i.name}`).slice(0, 8).join(", ");
      throw lineError(`unknown item "${name}" in ${source}${suggestions ? ` (available: ${suggestions})` : ""}`);
    }
    if (matches.length > 1 || !explicitType && hasBundle) {
      const options = matches.map((m) => `${m.type}:${name}@${source}`);
      if (!explicitType && hasBundle)
        options.push(`bundle:${name}@${source}`);
      throw new CommandError(`"${name}" is ambiguous in ${source}; use one of: ${options.join(", ")}`);
    }
    const type = matches[0].type;
    if (matches[0].error !== undefined)
      throw new CommandError(`${source}: ${type} ${name}: ${matches[0].error}`);
    edits.push(() => addInstallEntry(path, type, `${name}@${source}`));
  };
  await withSyncLock(ctx, async () => {
    for (const spec of args.items)
      await planItem(spec);
  });
  const additions = await missingSources(ctx, config, bundles, path, Boolean(args.project));
  for (const a of additions) {
    edits.push(() => {
      addSource(path, a.name, a.def);
      trustDef(ctx, a.name, a.def);
    });
  }
  for (const edit of edits)
    edit();
  return sync(ctx);
}
async function missingSources(ctx, config, bundles, path, project) {
  const scope = project ? "project" : "user";
  const missing = [];
  for (const b of bundles) {
    for (const f of b.foreign) {
      if (servingSource(config, scope, f.url) !== undefined)
        continue;
      if (!missing.some((m) => sameIdentity(m.f.url, f.url)))
        missing.push({ bundle: b.name, f });
    }
  }
  if (missing.length === 0)
    return [];
  const taken = new Map([...config.sources.values()].map((s) => [s.name, s.git ?? s.url ?? s.local ?? ""]));
  const free = (name, url) => sourceEntry(path, name) === undefined && (!taken.has(name) || sameIdentity(taken.get(name), url));
  const suggest = (f) => {
    if (free(f.derivedName, f.url))
      return f.derivedName;
    let n = 2;
    while (!free(`${f.derivedName}-${n}`, f.url))
      n++;
    return `${f.derivedName}-${n}`;
  };
  const defOf = (f) => f.kind === "git" ? { git: f.url } : { url: f.url };
  const flag = project ? " --project" : "";
  if (!ctx.prompt) {
    const lines = missing.map((m) => `  skilletor add ${suggest(m.f)} ${m.f.spec}${flag}`);
    const names = [...new Set(missing.map((m) => m.bundle))].join(", ");
    throw new CommandError(`bundle ${names} needs sources you don't have yet; nothing was changed. Add them, then install again:
${lines.join(`
`)}`);
  }
  const out = [];
  for (const { bundle, f } of missing) {
    const fallback = suggest(f);
    const question = `bundle ${bundle} needs a source you don't have yet: ${f.spec} \u2192 ${f.url} \u2014 ` + `add it as [${fallback}]? (name, or n to skip)`;
    let note = "";
    for (;; ) {
      const answer = (await ctx.prompt.ask(note + question)).trim();
      if (/^(n|no)$/i.test(answer))
        break;
      const name = answer || fallback;
      if (!isSourceName(name)) {
        note = `"${name}" is not a valid source name. `;
        continue;
      }
      if (!free(name, f.url)) {
        const own = sourceEntry(path, name);
        note = `"${name}" is already a source with another address (${own !== undefined ? addressText(own) : taken.get(name)}). `;
        continue;
      }
      out.push({ name, def: defOf(f), url: f.url });
      taken.set(name, f.url);
      break;
    }
  }
  return out;
}
function checkBundle(cat, name, source) {
  if (!cat.bundles.some((b) => b.name === name)) {
    const known = cat.bundles.map((b) => b.name).slice(0, 8).join(", ");
    throw lineError(`unknown bundle "${name}" in ${source}${known ? ` (available bundles: ${known})` : ""}`);
  }
  try {
    return expandBundle(cat, name).foreign;
  } catch (err) {
    if (err instanceof BundleError)
      throw new CommandError(`${source}: ${err.message}`);
    throw err;
  }
}
async function cmdUninstall(ctx, args) {
  const project = Boolean(args.project);
  const path = configPath(ctx, project);
  const scopeName = project ? "project" : "user";
  const lock = readLock(join16(dirname6(path), "skilletor.lock.json"));
  const parsed = args.items.map((spec) => ({ spec, ...parseItemSpec(spec) }));
  const errors = [];
  const hints = [];
  const where = `the ${scopeName} config`;
  const bundlesHere = bundleEntries(path);
  for (const p of parsed) {
    const explicit = p.bundle ? [] : findInstallEntries(path, p.name, p.source, p.type);
    const bundleHit = bundlesHere.some((b) => b.name === p.name && b.source === p.source);
    if (!p.bundle && !p.type && !p.name.includes(WILDCARD) && bundleHit) {
      if (explicit.length) {
        errors.push(`${p.name}@${p.source} is ambiguous in ${where}: it names a bundle and ` + `${explicit.map((e) => `${e.type}:${p.name}@${p.source}`).join(", ")}; use a prefix (bundle:${p.name}@${p.source})`);
      } else {
        p.bundle = true;
      }
      continue;
    }
    if (p.bundle) {
      if (!bundleHit) {
        errors.push(`bundle:${p.name}@${p.source} is not declared in ${where} (${path})${bundleElsewhere(ctx, p, project)}`);
      }
      continue;
    }
    const label = p.type ? `${p.type}:${p.name}@${p.source}` : `${p.name}@${p.source}`;
    const cover = p.name.includes(WILDCARD) ? { source: p.source, wilds: [], bundles: [], confirmed: false } : covering(path, lock, bundlesHere, p.name, p.source, p.type, explicit.map((e) => e.type));
    const text = coverText(cover);
    if (explicit.length === 0) {
      if (text && cover.confirmed) {
        errors.push(`${label} is not declared explicitly; it is installed by the ${text} in ${where}. To drop it, ` + wayOut(cover, project));
      } else if (text) {
        errors.push(`${label} is not declared in ${where} (${path}); the ${text} there installs every matching item of its type ` + `from ${p.source}, so if ${p.source} offers it: ${wayOut(cover, project)}`);
      } else {
        errors.push(`${label} is not declared in ${where} (${path})${declaredElsewhere(ctx, path, p, project)}`);
      }
    } else if (text) {
      hints.push(`${label} removed, but the ${text} in ${where} still installs it on the next sync. To drop it, ` + wayOut(cover, project));
    }
  }
  if (errors.length)
    throw new CommandError(errors.map(displaySafe).join(`
`));
  for (const p of parsed) {
    if (p.bundle)
      removeBundleEntries(path, p.name, p.source);
    else
      removeInstallEntries(path, p.name, p.source, p.type);
  }
  return { report: await sync(ctx), hints };
}
function covering(path, lock, bundlesHere, name, source, type, explicitTypes) {
  const found = findWildcardEntries(path, source, type).filter((w) => matchesPattern(w.pattern, name)).map((w) => ({ type: w.type, pattern: w.pattern }));
  const locked = (t) => Object.entries(lock).filter(([key, e]) => {
    const k = parseLockKey(key);
    return nameKey(k.name) === nameKey(name) && (!t || k.type === t) && e.source === source;
  });
  const inLock = (t) => locked(t).length > 0;
  const labels = new Set(bundlesHere.map(bundleLabel));
  const bundles = [...new Set(locked(type).flatMap(([, e]) => (e.via ?? []).filter((v) => labels.has(v))))];
  const confirmed = bundles.length > 0 || found.some((w) => inLock(w.type));
  if (type)
    return { source, wilds: found, bundles, confirmed };
  const known = found.filter((w) => explicitTypes.includes(w.type) || inLock(w.type));
  return { source, wilds: known.length || explicitTypes.length ? known : found, bundles, confirmed };
}
function coverEntries(c) {
  return [...c.wilds.map((w) => `${w.type}:${w.pattern}@${c.source}`), ...c.bundles];
}
function coverText(c) {
  const plural = (n, word) => n === 1 ? word : `${word}s`;
  const parts = [];
  const wilds = coverEntries(c).slice(0, c.wilds.length);
  if (wilds.length)
    parts.push(`${plural(wilds.length, "wildcard")} ${wilds.join(", ")}`);
  if (c.bundles.length)
    parts.push(`${plural(c.bundles.length, "bundle")} ${c.bundles.join(", ")}`);
  return parts.join(" and ");
}
function wayOut(c, project) {
  const flag = project ? " --project" : "";
  const cmds = coverEntries(c).map((e) => `skilletor uninstall '${e}'${flag}`).join(" or ");
  const what = !c.bundles.length ? "the wildcard" : !c.wilds.length ? "the bundle" : "them";
  return `uninstall ${what} (${cmds}), or keep it and gate the item via vars ` + `if its template renders empty for some value (an empty render is skipped).`;
}
function bundleElsewhere(ctx, p, project) {
  if (!project && !projectDirOf(ctx))
    return "";
  const hit = bundleEntries(configPath(ctx, !project)).some((b) => b.name === p.name && b.source === p.source);
  if (!hit)
    return "";
  return project ? "; the user config declares it (run without --project)" : "; the project config declares it (use --project)";
}
function declaredElsewhere(ctx, path, p, project) {
  if (p.type) {
    const other = findInstallEntries(path, p.name, p.source).map((e) => `${e.type}:${p.name}@${p.source}`);
    if (other.length)
      return `; it is declared as ${other.join(", ")}`;
  }
  if (!project && !projectDirOf(ctx))
    return "";
  const otherPath = configPath(ctx, !project);
  const hit = findInstallEntries(otherPath, p.name, p.source, p.type).length > 0 || !p.name.includes(WILDCARD) && findWildcardEntries(otherPath, p.source, p.type).some((w) => matchesPattern(w.pattern, p.name));
  if (!hit)
    return "";
  return project ? "; the user config declares it (run without --project)" : "; the project config declares it (use --project)";
}
function cmdTrust(ctx, args) {
  const config = load(ctx);
  const src = config.sources.get(args.name);
  if (!src)
    throw lineError(`unknown source: ${args.name}`);
  const backend = resolveBackend(src, ctx.home);
  new State(ctx.stateRoot).trust(args.name, backend);
  return { name: args.name, kind: backend.kind, url: backend.address };
}
function trustDef(ctx, name, def) {
  new State(ctx.stateRoot).trust(name, resolveBackend({ name, ...def, origins: {} }, ctx.home));
}
function parseItemSpec(spec) {
  const at = spec.lastIndexOf("@");
  if (at <= 0 || at === spec.length - 1) {
    throw lineError(`item "${spec}" must be name@source (or type:name@source)`);
  }
  const source = spec.slice(at + 1);
  let name = spec.slice(0, at);
  let type;
  let bundle;
  const colon = name.indexOf(":");
  if (colon !== -1) {
    const prefix = name.slice(0, colon);
    if (prefix === "bundle")
      bundle = true;
    else if (prefix === "skill" || prefix === "agent" || prefix === "rule")
      type = prefix;
    else
      throw lineError(`unknown type prefix "${prefix}" in "${spec}"`);
    name = name.slice(colon + 1);
  }
  if (name === "")
    throw lineError(`item "${spec}" has an empty name`);
  if (bundle) {
    if (name.includes(WILDCARD))
      throw lineError(`"${spec}": patterns over bundle names are not supported`);
    return { bundle, name, source };
  }
  if (name.includes(WILDCARD) && !type) {
    throw lineError(`wildcard "${spec}" needs a type prefix: rule:${name}@${source}, skill:${name}@${source} or agent:${name}@${source}`);
  }
  return { type, name, source };
}
function declaredItems(config) {
  const items = [...config.user.install];
  if (config.project)
    items.push(...config.project.install);
  return items.map((i) => ({ key: i.target, source: i.source }));
}
function usedSources(config) {
  const used = new Set(declaredItems(config).map((i) => i.source));
  for (const scope of [config.user, config.project]) {
    for (const w of [...scope?.wildcards ?? [], ...scope?.bundles ?? []])
      used.add(w.source);
  }
  return used;
}
function installedKey(target, source) {
  const slash = target.indexOf("/");
  return `${target.slice(0, slash + 1)}${nameKey(target.slice(slash + 1))}@${source}`;
}
function installedSet(ctx, config) {
  const set = new Set;
  for (const i of declaredItems(config))
    set.add(installedKey(i.key, i.source));
  const projectDir = projectDirOf(ctx);
  for (const scope of ["user", "project"]) {
    const dir = scope === "user" ? claudeConfigDirOf(ctx.home, ctx.claudeConfigDir) : join16(projectDir ?? "", ".claude");
    if (scope === "project" && !projectDir)
      continue;
    for (const [key, entry] of Object.entries(readLock(join16(dir, "skilletor.lock.json")))) {
      if (entry.skipped)
        continue;
      set.add(installedKey(parseLockKey(key).target, entry.source));
    }
  }
  return set;
}

// src/hooks.ts
import { execFileSync as execFileSync3, spawn as spawn2 } from "child_process";
import { existsSync as existsSync12, mkdirSync as mkdirSync5, readFileSync as readFileSync13, writeFileSync as writeFileSync4 } from "fs";
import { isAbsolute as isAbsolute4, join as join17, resolve as resolvePath7 } from "path";
var HOST_EVENTS = {
  "session-start": { name: "SessionStart", placement: "session-start-input" },
  "user-prompt-submit": { name: "UserPromptSubmit", placement: "prompt-input" },
  "post-tool-use": { name: "PostToolUse", placement: "tool-result" },
  "cwd-changed": { name: "CwdChanged" }
};
function hookEffects(out, event) {
  const effects = [];
  if (out.systemMessage)
    effects.push({ kind: "notify-user", text: out.systemMessage });
  const context = out.hookSpecificOutput?.additionalContext;
  const placement = HOST_EVENTS[event]?.placement;
  if (context && placement)
    effects.push({ kind: "add-context", text: context, audience: "model", placement });
  return effects.length ? effects : { kind: "no-decision" };
}
function hookInputOf(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value) ? value : {};
}
var text = (v) => typeof v === "string" && v !== "" ? v : undefined;
var SESSION_START_TIMEOUT_MS = 5000;
var DEFAULT_INTERVAL = 600;
var MOVE_DEADLINE_MS = 20000;
function projectKeyOf(ctx, input) {
  return ctx.projectDir ?? text(input.cwd) ?? "";
}
function warn(message) {
  return { systemMessage: displaySafe(`skilletor: ${message}`) };
}
function toOutput(report, eventName, where) {
  const h = reportHook(report, where);
  if (!h.systemMessage && !h.additionalContext)
    return {};
  return {
    systemMessage: h.systemMessage,
    hookSpecificOutput: { hookEventName: eventName, additionalContext: h.additionalContext }
  };
}
function gitTopLevel(cwd) {
  try {
    const top = execFileSync3("git", ["-C", cwd, "rev-parse", "--show-toplevel"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 2000,
      windowsHide: true,
      env: gitEnv()
    }).trim();
    return top ? resolvePath7(top) : undefined;
  } catch {
    return;
  }
}
function projectRootOf(cwd) {
  return gitTopLevel(cwd) ?? cwd;
}
function isProjectCheckout(root, ctx) {
  return !samePath(root, ctx.home) && existsSync12(join17(root, ".claude", "skilletor.json"));
}
function workingProject(projectDir, cwd, ctx) {
  if (cwd === undefined || !isAbsolute4(cwd) || samePath(cwd, projectDir))
    return projectDir;
  const root = gitTopLevel(cwd);
  if (root === undefined || samePath(root, projectDir) || !isProjectCheckout(root, ctx))
    return projectDir;
  return samePath(projectRootOf(projectDir), root) ? projectDir : root;
}
async function runHook(event, givenInput, hookCtx) {
  const input = hookInputOf(givenInput);
  try {
    if (event === "cwd-changed")
      return await cwdChanged(input, hookCtx);
    if (event === "post-tool-use")
      return await postToolUse(input, hookCtx);
    const cwd = text(input.cwd);
    let projectDir = hookCtx.projectDir;
    if (!projectDir)
      projectDir = projectRootOf(cwd ?? process.cwd());
    else if (event === "session-start" || event === "user-prompt-submit")
      projectDir = workingProject(projectDir, cwd, hookCtx);
    const ctx = { ...hookCtx, projectDir };
    switch (event) {
      case "session-start":
        return await sessionStart(input, ctx);
      case "user-prompt-submit":
        return await userPromptSubmit(input, ctx);
      case "__sync-background":
        await syncBackground(input, ctx);
        return {};
      default:
        return warn(`unknown hook event: ${event}`);
    }
  } catch (err) {
    return warn(err.message);
  }
}
async function sessionStart(input, ctx) {
  let out;
  try {
    out = await checkAndSync(input, ctx);
  } catch (err) {
    out = warn(err.message);
  }
  recordSessionCwd(input, ctx);
  const source = input.source;
  if (ctx.harness === "codex" && (source === undefined || source === null || source === "startup" || source === "clear")) {
    out = withCodexRules(out, codexRulesFiles(ctx), "SessionStart");
  }
  if (ctx.harness === "hermes")
    out = withHermesOptIn(out, ctx);
  return out;
}
function withHermesOptIn(out, ctx) {
  const hint = hermesOptInHint(ctx);
  if (!hint)
    return out;
  const line = warn(hint).systemMessage;
  const result = { ...out, systemMessage: [out.systemMessage, line].filter(Boolean).join("; ") };
  const context = out.hookSpecificOutput?.additionalContext;
  if (context)
    result.hookSpecificOutput = { ...out.hookSpecificOutput, additionalContext: `${context}
${line}` };
  return result;
}
function withCodexRules(out, files, eventName, note) {
  const texts = [];
  const problems = [];
  for (const file of files) {
    try {
      texts.push(readFileSync13(file, "utf8"));
    } catch (err) {
      problems.push(`cannot read ${file} (${err.message})`);
    }
  }
  const result = { ...out };
  if (problems.length)
    result.systemMessage = [out.systemMessage, warn(problems.join("; ")).systemMessage].filter(Boolean).join("; ");
  if (texts.length) {
    const rules = [...texts, ...note ? [note] : []].join(`
`);
    const report = out.hookSpecificOutput?.additionalContext;
    result.hookSpecificOutput = { hookEventName: eventName, additionalContext: report ? `${rules}
${report}` : rules };
  }
  return result;
}
function withMovedCodexRules(out, { left, root }, ctx) {
  const files = codexRulesFiles({ ...ctx, projectDir: root }, "project");
  if (files.length === 0)
    return withoutCodexRules(out, left, root, ctx);
  const note = `skilletor: the rules above are the project rules of ${root}; they replace the project rules of the ` + `checkout this session came from. If their text is cut, read ${files.join(", ")}`;
  return withCodexRules(out, files, "UserPromptSubmit", displaySafe(note));
}
function withoutCodexRules(out, left, root, ctx) {
  if (ctx.projectDir !== undefined && samePath(ctx.projectDir, left))
    return out;
  if (codexRulesFiles({ ...ctx, projectDir: left }, "project").length === 0)
    return out;
  const user = codexRulesFiles(ctx, "user").length ? " The user rules still apply." : "";
  const line = displaySafe(`skilletor: the project rules of ${left} do not apply in ${root}; no project rules replace them.${user}`);
  const report = out.hookSpecificOutput?.additionalContext;
  return { ...out, hookSpecificOutput: { hookEventName: "UserPromptSubmit", additionalContext: report ? `${line}
${report}` : line } };
}
async function checkAndSync(input, ctx) {
  const budgetDeadline = Date.now() + MOVE_DEADLINE_MS;
  const deadline = ctx.deadline === undefined ? budgetDeadline : Math.min(ctx.deadline, budgetDeadline);
  const engineCtx = { ...ctx, timeoutMs: ctx.timeoutMs ?? SESSION_START_TIMEOUT_MS, deadline };
  const state = new State(ctx.stateRoot);
  const key = projectKeyOf(ctx, input);
  const chk = await check(engineCtx);
  if (chk.error)
    return warn(chk.error);
  state.markChecked(key);
  if (!chk.changed)
    return unchangedOutput(chk);
  let report;
  try {
    report = await sync(engineCtx);
  } catch (err) {
    if (err instanceof SyncLockTimeoutError)
      dueAgain(state, key);
    throw err;
  }
  return toOutput(report, "SessionStart");
}
function dueAgain(state, key) {
  try {
    state.clearChecked(key);
  } catch {}
}
function unchangedOutput(chk) {
  if (!chk.trustRequests?.length)
    return chk.warnings.length ? warn(chk.warnings.join("; ")) : {};
  return toOutput(trustReport(chk), "SessionStart");
}
function trustReport(chk) {
  const report = { scopes: [] };
  for (const { scope, ...request } of chk.trustRequests ?? []) {
    let rep = report.scopes.find((s) => s.scope === scope);
    if (!rep)
      report.scopes.push(rep = emptyScopeReport(scope));
    rep.trustRequests.push(request);
  }
  report.scopes[0].warnings.push(...chk.warnings);
  return report;
}
async function moveCheckout(move, ctx) {
  const root = projectRootOf(move.cwd);
  const answered = (out) => ({ out, answered: root });
  try {
    if (!isProjectCheckout(root, ctx))
      return { out: {} };
    if (move.oldCwd !== undefined && samePath(projectRootOf(move.oldCwd), root))
      return { out: {} };
    const deadline = ctx.deadline ?? Date.now() + MOVE_DEADLINE_MS;
    const moved = {
      ...ctx,
      projectDir: root,
      timeoutMs: ctx.timeoutMs ?? SESSION_START_TIMEOUT_MS,
      deadline,
      lockTimeoutMs: ctx.lockTimeoutMs ?? (move.lockUntilDeadline ? Math.max(0, deadline - Date.now()) : undefined)
    };
    const chk = await check(moved, { scope: "project", local: true });
    if (chk.error)
      return answered(cannotSync(root, chk.error));
    if (!chk.changed) {
      if (chk.trustRequests?.length)
        return answered(movedOutput(trustReport(chk), root, move.eventName));
      return chk.warnings.length ? answered(cannotSync(root, chk.warnings.join("; "))) : { out: {} };
    }
    const report = await sync(moved, { scope: "project", ifChanged: true });
    if (!report.error && report.scopes.length === 0)
      return { out: {} };
    if (report.error)
      return answered(cannotSync(root, report.error));
    const out = movedOutput(report, root, move.eventName);
    return answered(ctx.harness === "hermes" && report.scopes.some(addsHermesSkill) ? withHermesTrust(out, root) : out);
  } catch (err) {
    const out = cannotSync(root, err.message);
    return err instanceof SyncLockTimeoutError ? { out } : answered(out);
  }
}
function markAnswered(state, answered, ctx) {
  if (answered === undefined)
    return;
  state.markChecked(ctx.projectDir && samePath(ctx.projectDir, answered) ? ctx.projectDir : answered);
}
function cannotSync(dir, message) {
  return warn(`cannot sync ${dir}: ${message} \u2014 run there: skilletor sync`);
}
function movedOutput(report, dir, eventName) {
  const out = toOutput(report, eventName, dir);
  if (!out.systemMessage)
    return out;
  const fixes = [
    ...new Set(report.scopes.flatMap((s) => s.trustRequests.map((t) => `skilletor trust ${t.name}`))),
    ...report.scopes.some((s) => s.warnings.length > 0 || s.conflicts.length > 0) ? ["skilletor sync"] : []
  ];
  const result = {
    systemMessage: displaySafe(`${out.systemMessage}${fixes.length ? ` \u2014 run there: ${fixes.join("; ")}` : ""}`)
  };
  const context = out.hookSpecificOutput?.additionalContext;
  if (context)
    result.hookSpecificOutput = { hookEventName: eventName, additionalContext: `${displaySafe(`skilletor: in ${dir}:`)}
${context}` };
  return result;
}
function addsHermesSkill(s) {
  return [...s.added, ...s.updated].some((it) => {
    const { harness, type } = parseLockKey(it.key);
    return type === "skill" && (harness === "hermes" || harness === "codex");
  });
}
function withHermesTrust(out, dir) {
  const command = `hermes skills trust ${dir}`;
  const result = {
    ...out,
    systemMessage: displaySafe(`${out.systemMessage} \u2014 if Hermes does not trust this project yet: ${command}`)
  };
  const context = out.hookSpecificOutput?.additionalContext;
  if (context) {
    const line = `- Hermes loads project skills only from a project it trusts; if this one is not yet, the user can run: ${command}`;
    result.hookSpecificOutput = { ...out.hookSpecificOutput, additionalContext: `${context}
${displaySafe(line)}` };
  }
  return result;
}
async function cwdChanged(input, ctx) {
  const cwd = text(input.new_cwd) ?? text(input.cwd);
  if (cwd === undefined)
    return {};
  const move = { cwd, oldCwd: text(input.old_cwd), eventName: "CwdChanged", lockUntilDeadline: true };
  const { out, answered } = await moveCheckout(move, ctx);
  try {
    markAnswered(new State(ctx.stateRoot), answered, ctx);
  } catch {}
  return out.systemMessage ? { systemMessage: out.systemMessage } : {};
}
async function postToolUse(input, ctx) {
  return (await sessionMove(input, ctx, new State(ctx.stateRoot), { eventName: "PostToolUse", lockUntilDeadline: true })).out;
}
var followsMoves = (ctx) => ctx.harness === "codex" || ctx.harness === "hermes";
var sessionOf = (input) => typeof input.session_id === "string" ? input.session_id : "";
function recordSessionCwd(input, ctx) {
  const cwd = text(input.cwd);
  if (cwd === undefined)
    return;
  try {
    new State(ctx.stateRoot).putSessionCwd(sessionOf(input), cwd);
  } catch {}
}
async function sessionMove(input, ctx, state, event) {
  const cwd = text(input.cwd);
  if (cwd === undefined)
    return { out: {} };
  const session = sessionOf(input);
  const last = state.sessionCwd(session);
  if (last !== undefined && samePath(last, cwd))
    return { out: {} };
  const { out, answered } = await moveCheckout({ cwd, oldCwd: last, ...event }, ctx);
  try {
    markAnswered(state, answered, ctx);
    state.putSessionCwd(session, cwd);
  } catch {}
  if (ctx.harness !== "codex" || last === undefined)
    return { out };
  const root = projectRootOf(cwd);
  const left = projectRootOf(last);
  return samePath(left, root) ? { out } : { out, entered: { left, root } };
}
function joined(pending, moved) {
  const says = (o) => Boolean(o?.systemMessage || o?.hookSpecificOutput?.additionalContext);
  if (!says(moved))
    return pending ?? {};
  if (!says(pending))
    return moved;
  const parts = [pending, moved];
  const out = {};
  const lines = parts.map((p) => p.systemMessage).filter(Boolean);
  if (lines.length)
    out.systemMessage = lines.join("; ");
  if (parts.some((p) => p.hookSpecificOutput?.additionalContext)) {
    const context = parts.map((p) => p.hookSpecificOutput?.additionalContext || p.systemMessage).filter(Boolean);
    out.hookSpecificOutput = { hookEventName: "UserPromptSubmit", additionalContext: context.join(`
`) };
  }
  return out;
}
async function userPromptSubmit(input, ctx) {
  const state = new State(ctx.stateRoot);
  const key = projectKeyOf(ctx, input);
  const { out: moved, entered } = followsMoves(ctx) ? await sessionMove(input, ctx, state, { eventName: "UserPromptSubmit" }) : { out: {}, entered: undefined };
  const pending = state.takePendingReport(key);
  let interval = DEFAULT_INTERVAL;
  try {
    interval = loadConfig({ home: ctx.home, claudeConfigDir: ctx.claudeConfigDir, projectDir: projectDirOf(ctx) }).checkInterval;
  } catch {}
  if (interval > 0 && state.isDue(key, interval)) {
    state.markChecked(key);
    (ctx.background ?? defaultBackground)(ctx);
  }
  const out = joined(pending, moved);
  return entered === undefined ? out : withMovedCodexRules(out, entered, ctx);
}
async function syncBackground(input, ctx) {
  const key = projectKeyOf(ctx, input);
  const state = new State(ctx.stateRoot);
  let output;
  try {
    output = toOutput(await sync(ctx), "UserPromptSubmit");
  } catch (err) {
    if (err instanceof SyncLockTimeoutError)
      return dueAgain(state, key);
    output = warn(err.message);
  }
  if (output.systemMessage || output.hookSpecificOutput) {
    state.putPendingReport(key, output);
  }
}
var BUN_DROPPED_ENV = [
  "BUN_OPTIONS",
  "BUN_INSPECT_PRELOAD",
  "BUN_INSPECT",
  "BUN_INSPECT_CONNECT_TO",
  "NODE_PATH",
  "NODE_COMPILE_CACHE",
  "BUN_INTERNAL_WEBVIEW_HOST"
];
function defaultBackground(ctx, spawnChild = spawn2) {
  if (!ctx.binPath)
    return;
  const env = { ...process.env, SKILLETOR_PROJECT_DIR: ctx.projectDir ?? "" };
  const flags = [];
  if (process.versions.bun) {
    flags.push("--no-install", `--config=${emptyBunConfig(ctx)}`, "--no-env-file");
    for (const name of BUN_DROPPED_ENV)
      delete env[name];
    env.BUN_RUNTIME_TRANSPILER_CACHE_PATH = "0";
  }
  const child = spawnChild(process.execPath, [...flags, ctx.binPath, "hook", "__sync-background"], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    env
  });
  child.unref();
}
function emptyBunConfig(ctx) {
  if (process.platform !== "win32")
    return "/dev/null";
  const path = join17(ctx.stateRoot, "empty-bunfig.toml");
  mkdirSync5(ctx.stateRoot, { recursive: true });
  writeFileSync4(path, "");
  return path;
}

// src/cli.ts
var VERSION = "0.12.0";
var USAGE = `skilletor ${VERSION}
Remote skills, agents and rules for Claude Code, Codex and Hermes Agent.

Usage:
  skilletor <command> [options]

Commands:
  sync                  Reconcile installed items with the config
  check                 Report whether a sync is due (writes nothing)
  status                Show declared vs. installed items
  diff <[type:]name>    Show the local edits of an item: its render against
                        its files on disk (nothing if it has none)
  discard <[type:]name> Put the render over each copy of an item held for
                        local edits, or detached: reinstalls a missing one,
                        removes one no longer declared; files the render
                        lacks stay ("nothing to discard" if none)
  detach <[type:]name>  Make each installed copy of an item your own: its
                        files stay, skilletor no longer updates or removes
                        them (discard takes a copy back)
  add [name] <spec>     Add and trust a source, then sync
  source list           List declared sources
  source remove <name>  Remove a source, then sync
  available [source]    List items offered by trusted sources
  install <item>...     Install items ([type:]name@source), then sync;
                        type:*@source installs every item of that type,
                        type:perl-*@source every one whose name matches;
                        bundle:name@source installs a bundle (a bare
                        name@source does too when no item has that name);
                        sources a bundle needs are offered for adding
                        (on a terminal; otherwise the add commands are shown)
  uninstall <item>...   Remove entries ([type:]name@source, type:*@source,
                        type:perl-*@source or bundle:name@source), then sync
  trust <source>        Trust a project-declared source

Options:
  --scope <s>           user | project | all (default: all; sync, check,
                        status, diff, discard, detach)
  --target <t>          claude | codex | hermes: only that target's copy
                        (discard, detach)
  --project             Edit the project config instead of the user config
                        (add, install, uninstall, source remove)
  --path <dir>          add: offer only the skills beneath <dir> of the
                        source (repeatable; not with a link into a directory)
  --json                Machine-readable output
                        (sync, check, status, source list, available)
  --force               sync: overwrite conflicting files with the render,
                        and held items' edited or deleted files too (not a
                        detached copy's);
                        source remove: remove even if items are installed
  --project-dir <dir>   Project root (default: git top level of cwd, else cwd)
  -h, --help            Show this help (anywhere; nothing else runs)
  -v, --version         Show the version (first argument only)

A usage error (an option the command does not accept, a value an option
cannot take or lacks, an extra argument) and a config error exit 2.
`;
var ACCEPTED = {
  sync: ["--scope", "--json", "--force"],
  check: ["--scope", "--json"],
  status: ["--scope", "--json"],
  diff: ["--scope"],
  discard: ["--scope", "--target"],
  detach: ["--scope", "--target"],
  add: ["--project", "--path"],
  "source list": ["--json"],
  "source remove": ["--project", "--force"],
  available: ["--json"],
  install: ["--project"],
  uninstall: ["--project"],
  trust: []
};
function unknownOption(cmd, flags) {
  if (cmd !== "source" && !Object.hasOwn(ACCEPTED, cmd))
    return;
  const key = cmd === "source" ? `source ${flags.rest[0]}` : cmd;
  const accepted = (Object.hasOwn(ACCEPTED, key) ? ACCEPTED[key] : undefined) ?? (cmd === "source" ? [...ACCEPTED["source list"], ...ACCEPTED["source remove"]] : []);
  return flags.options.find((o) => o !== "--project-dir" && !accepted.includes(o));
}
function parseFlags(args) {
  const flags = { scope: "all", json: false, force: false, project: false, paths: [], options: [], rest: [] };
  for (let i = 0;i < args.length; i++) {
    const a = args[i];
    if (a.startsWith("-"))
      flags.options.push(a.startsWith("--") ? a.replace(/=.*/s, "") : a);
    const value = (name, what) => {
      const v = a === name ? args[++i] : a.slice(name.length + 1);
      if (!v)
        flags.problem ??= `${name} needs ${what}`;
      return v || undefined;
    };
    if (a === "--json")
      flags.json = true;
    else if (a === "--force")
      flags.force = true;
    else if (a === "--project")
      flags.project = true;
    else if (/^--(json|force|project)=/s.test(a))
      flags.problem ??= `${a.replace(/=.*/s, "")} takes no value: ${a}`;
    else if (a === "--scope" || a.startsWith("--scope="))
      flags.scope = value("--scope", "a value (user, project or all)") ?? flags.scope;
    else if (a === "--project-dir" || a.startsWith("--project-dir="))
      flags.projectDir = value("--project-dir", "a directory") ?? flags.projectDir;
    else if (a === "--target" || a.startsWith("--target="))
      flags.target = value("--target", "a value (claude, codex or hermes)") ?? flags.target;
    else if (a === "--path" || a.startsWith("--path=")) {
      const dir = value("--path", "a directory");
      if (dir !== undefined)
        flags.paths.push(dir);
    } else
      flags.rest.push(a);
  }
  return flags;
}
var OPERANDS = {
  sync: { min: 0, max: 0 },
  check: { min: 0, max: 0 },
  status: { min: 0, max: 0 },
  diff: { min: 1, max: 1, missing: "diff needs an item ([type:]name)", named: true },
  discard: { min: 1, max: 1, missing: "discard needs an item ([type:]name)", named: true },
  detach: { min: 1, max: 1, missing: "detach needs an item ([type:]name)", named: true },
  add: { min: 1, max: 2, missing: "add needs a source spec" },
  "source list": { min: 0, max: 0 },
  "source remove": { min: 1, max: 1, missing: "source remove needs a name", named: true },
  available: { min: 0, max: 1 },
  install: { min: 1, max: Infinity, missing: "install needs at least one item" },
  uninstall: { min: 1, max: Infinity, missing: "uninstall needs at least one item" },
  trust: { min: 1, max: 1, missing: "trust needs a source name", named: true }
};
function usageError(cmd, flags) {
  const unknown = unknownOption(cmd, flags);
  if (unknown !== undefined) {
    const name = cmd === "source" && Object.hasOwn(ACCEPTED, `source ${flags.rest[0]}`) ? `source ${flags.rest[0]}` : cmd;
    return `unknown option for ${name}: ${unknown} (run skilletor --help)`;
  }
  if (flags.problem !== undefined)
    return flags.problem;
  if (!["user", "project", "all"].includes(flags.scope))
    return `invalid --scope: ${flags.scope}`;
  if (flags.target !== undefined && !HARNESSES.includes(flags.target)) {
    return `invalid --target: ${flags.target} (claude, codex or hermes)`;
  }
  const key = cmd === "source" ? `source ${flags.rest[0]}` : cmd;
  if (!Object.hasOwn(OPERANDS, key))
    return;
  const takes = OPERANDS[key];
  const operands = cmd === "source" ? flags.rest.slice(1) : flags.rest;
  if (operands.length < takes.min || takes.named && operands[0] === "")
    return takes.missing;
  if (operands.length > takes.max)
    return `unexpected argument for ${key}: ${operands[takes.max]} (run skilletor --help)`;
  return;
}
function makeContext2(flags) {
  const home = os2.homedir();
  let projectDir = flags.projectDir;
  try {
    if (projectDir === undefined)
      projectDir = projectRootOf(process.cwd());
    else if (projectDir !== "" && !isAbsolute5(projectDir))
      projectDir = resolve2(process.cwd(), projectDir);
  } catch (err) {
    if (err.code === "ENOENT") {
      throw new Error("the current directory no longer exists; pass --project-dir <dir>");
    }
    throw err;
  }
  return {
    home,
    projectDir,
    stateRoot: join18(claudeConfigDirOf(home), "skilletor")
  };
}
function ttyPrompter() {
  if (!process.stdin.isTTY || !process.stderr.isTTY)
    return;
  return {
    ask: async (question) => {
      const rl = createInterface({ input: process.stdin, output: process.stderr });
      try {
        return await rl.question(`${displaySafe(question)} `);
      } finally {
        rl.close();
      }
    }
  };
}
function statusText(report) {
  if (report.error)
    return displaySafe(`skilletor: config error \u2014 ${report.error}`);
  const lines = [];
  for (const s of report.scopes) {
    const claudeOnly = s.targets.length === 1 && s.targets[0] === "claude";
    lines.push(claudeOnly ? `${s.scope} scope:` : `${s.scope} scope (${s.targets.join(", ") || "no targets"}):`);
    const held = new Map((s.held ?? []).map((h) => {
      const paths = h.paths.map((p) => `${p.path} ${p.change}`).join(", ");
      return [h.key, `held (local edits): ${h.missing ? `missing (${paths})` : paths}`];
    }));
    for (const x of s.extraFiles ?? [])
      held.set(x.key, `local edits, not held: ${x.paths.map((p) => `${p} added`).join(", ")}`);
    for (const d of s.declared) {
      const mark = d.installed ? "\u2713" : d.skipped || d.detached ? "-" : "\xB7";
      const note = (d.skipped ? " (skipped: renders empty)" : "") + (d.detached ? " (detached: your own copy, without updates)" : "") + (d.partial ? " (partial: the last sync stopped midway)" : "") + (d.skillsMissing ? ` (skills not installed: ${d.skillsMissing.join(", ")})` : "") + (held.has(d.key) ? ` (${held.get(d.key)})` : "");
      lines.push(`  ${mark} ${d.key} @${d.source}${d.via ? ` via ${d.via}` : ""}${note}`);
    }
    for (const w of s.wildcards) {
      const pattern = w.entry.slice(0, w.entry.lastIndexOf("@")).replace(/^[a-z]+:/, "");
      lines.push(`  * ${w.type}s/${pattern} @${w.source} (${w.installed} installed)`);
    }
    for (const b of s.bundles)
      lines.push(`  * bundle:${b.name}@${b.source} (${b.installed} installed)`);
    for (const o of s.orphans)
      lines.push(`  ? ${o} (in lock, not declared${held.has(o) ? `; ${held.get(o)}` : ""})`);
    for (const t of s.trustRequests)
      lines.push(`  trust: ${t.name} (${backendLabel(t)})`);
  }
  if (report.projectIsHome)
    lines.push("project scope: none (the project directory is the home directory)");
  for (const w of report.warnings ?? [])
    lines.push(`warning: ${w}`);
  return lines.map(displaySafe).join(`
`);
}
function itemOperand(cmd, operand) {
  const colon = operand.indexOf(":");
  if (colon === -1)
    return { name: operand };
  const type = operand.slice(0, colon);
  const name = operand.slice(colon + 1);
  if (!ITEM_TYPES.includes(type))
    return { error: `${cmd}: unknown item type ${type} in ${operand} (skill, agent or rule)` };
  if (name === "")
    return { error: `${cmd} needs an item ([type:]name)` };
  return { type, name };
}
function printLines(stream, lines) {
  stream.write(lines.map(displaySafe).join(`
`) + `
`);
}
function printText(stream, text) {
  printLines(stream, text.split(`
`));
}
function syncText(r) {
  const text = reportText(r);
  const runLevel = Boolean(r.warnings?.length || r.notes?.length);
  if (runLevel && !reportText({ ...r, warnings: undefined, notes: undefined }))
    return `skilletor: up to date
${text}`;
  return text || "skilletor: up to date";
}
function syncFailed(r, opts = {}) {
  if (opts.saved === undefined) {
    printText(process.stderr, opts.json ? reportJson(r) : reportText(r));
  } else {
    printLines(process.stderr, [
      `skilletor: config error, nothing synced \u2014 ${r.error}`,
      `skilletor: the config edit itself was saved in ${opts.saved} (not rolled back); fix the error, then run skilletor sync`
    ]);
  }
  return 2;
}
function configFailed(text) {
  printText(process.stderr, text);
  return 2;
}
async function run(argv) {
  if (argv[0] === "--version" || argv[0] === "-v") {
    process.stdout.write(VERSION + `
`);
    return 0;
  }
  if (argv.length === 0 || argv.includes("--help") || argv.includes("-h")) {
    process.stdout.write(USAGE);
    return 0;
  }
  const cmd = argv[0];
  if (cmd.startsWith("-")) {
    printLines(process.stderr, [`skilletor: unknown option: ${cmd} (run skilletor --help)`]);
    return 2;
  }
  const flags = parseFlags(argv.slice(1));
  if (cmd === "hook")
    return runHookCommand(flags.rest);
  const usage = usageError(cmd, flags);
  if (usage !== undefined) {
    printLines(process.stderr, [`skilletor: ${usage}`]);
    return 2;
  }
  try {
    const ctx = makeContext2(flags);
    switch (cmd) {
      case "sync": {
        const r = await sync(ctx, { scope: flags.scope, force: flags.force });
        if (r.error)
          return syncFailed(r, { json: flags.json });
        printText(process.stdout, flags.json ? reportJson(r) : syncText(r));
        return 0;
      }
      case "check": {
        const r = await check(ctx, { scope: flags.scope });
        if (r.error)
          return configFailed(flags.json ? JSON.stringify(r, null, 2) : `skilletor: ${r.error}`);
        printText(process.stdout, flags.json ? JSON.stringify(r, null, 2) : r.changed ? "changed" : "up to date");
        return r.changed ? 1 : 0;
      }
      case "status": {
        const r = status(ctx, { scope: flags.scope });
        if (r.error)
          return configFailed(flags.json ? JSON.stringify(r, null, 2) : statusText(r));
        printText(process.stdout, flags.json ? JSON.stringify(r, null, 2) : statusText(r));
        return 0;
      }
      case "diff": {
        const item = itemOperand(cmd, flags.rest[0]);
        if ("error" in item) {
          printLines(process.stderr, [`skilletor: ${item.error}`]);
          return 2;
        }
        const r = await diffItems(ctx, item, { scope: flags.scope });
        if (r.error)
          return configFailed(`skilletor: config error \u2014 ${r.error}`);
        for (const w of r.warnings)
          printLines(process.stderr, [`skilletor: warning: ${w}`]);
        if (r.unknown) {
          printLines(process.stderr, [`skilletor: no item ${flags.rest[0]} is declared or installed${flags.scope === "all" ? "" : ` in the ${flags.scope} scope`}`]);
          return 2;
        }
        if (r.items.length)
          printText(process.stdout, r.items.map((i) => i.diff).join(`
`).replace(/\n$/, ""));
        return 0;
      }
      case "discard":
      case "detach": {
        const item = itemOperand(cmd, flags.rest[0]);
        if ("error" in item) {
          printLines(process.stderr, [`skilletor: ${item.error}`]);
          return 2;
        }
        const opts = { scope: flags.scope, target: flags.target };
        const discard = cmd === "discard" ? await discardItems(ctx, item, opts) : undefined;
        const r = discard ?? await detachItems(ctx, item, opts);
        if (r.error)
          return configFailed(`skilletor: config error \u2014 ${r.error}`);
        for (const w of r.warnings)
          printLines(process.stderr, [`skilletor: warning: ${w}`]);
        if (r.unknown) {
          printLines(process.stderr, [`skilletor: no item ${flags.rest[0]} is declared or installed${flags.scope === "all" ? "" : ` in the ${flags.scope} scope`}`]);
          return 2;
        }
        printText(process.stdout, discard ? discardText(discard.copies) : detachText(r.copies));
        return r.copies.some(copyFailed) ? 1 : 0;
      }
      case "add": {
        const name = flags.rest.length >= 2 ? flags.rest[0] : undefined;
        const spec = flags.rest.length >= 2 ? flags.rest[1] : flags.rest[0];
        const r = await cmdAdd(ctx, { name, spec, project: flags.project, paths: flags.paths });
        const def = JSON.stringify(r.def);
        printLines(process.stdout, [r.kept ? `source ${r.name} already added (${def}), kept as is` : `added source ${r.name} (${def})`]);
        if (r.report.error)
          return syncFailed(r.report, { saved: r.kept ? undefined : configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r.report));
        return 0;
      }
      case "source": {
        const sub = flags.rest[0];
        if (sub === "list") {
          const list = cmdSourceList(ctx);
          if (flags.json)
            printText(process.stdout, JSON.stringify(list, null, 2));
          else
            printLines(process.stdout, list.map((s) => `${s.name} [${s.origin}] ${JSON.stringify(s.def)}`));
          return 0;
        }
        if (sub === "remove") {
          const name = flags.rest[1];
          const r = await cmdSourceRemove(ctx, { name, project: flags.project, force: flags.force });
          if (r.error)
            return syncFailed(r, { saved: configPath(ctx, flags.project) });
          printText(process.stdout, reportText(r) || displaySafe(`removed source ${name}`));
          return 0;
        }
        process.stderr.write(`skilletor: usage: source list | source remove <name>
`);
        return 2;
      }
      case "available": {
        const items = await cmdAvailable(ctx, { source: flags.rest[0] });
        if (flags.json) {
          printText(process.stdout, JSON.stringify(items, null, 2));
        } else {
          const lines = items.flatMap((i) => {
            const line = `${i.installed ? "\u2713" : " "} ${i.type} ${i.name}@${i.source}${i.description ? ` \u2014 ${i.description}` : ""}`;
            if (i.type !== "bundle")
              return i.error !== undefined ? [line, `    error: ${i.error}`] : [line];
            return [line, `    ${i.error !== undefined ? `error: ${i.error}` : i.members.join(", ") || "(no items)"}`];
          });
          printLines(process.stdout, lines);
        }
        return 0;
      }
      case "install": {
        const r = await cmdInstall({ ...ctx, prompt: ttyPrompter() }, { items: flags.rest, project: flags.project });
        if (r.error)
          return syncFailed(r, { saved: configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r));
        return 0;
      }
      case "uninstall": {
        const r = await cmdUninstall(ctx, { items: flags.rest, project: flags.project });
        for (const h of r.hints)
          printLines(process.stderr, [`skilletor: warning: ${h}`]);
        if (r.report.error)
          return syncFailed(r.report, { saved: configPath(ctx, flags.project) });
        printText(process.stdout, syncText(r.report));
        return 0;
      }
      case "trust": {
        const r = cmdTrust(ctx, { name: flags.rest[0] });
        printLines(process.stdout, [`trusted source ${r.name} (${backendLabel(r)})`]);
        return 0;
      }
      default:
        printLines(process.stderr, [`skilletor: unknown command: ${cmd}`]);
        return 2;
    }
  } catch (err) {
    if (err instanceof ConfigError)
      return configFailed(flags.json ? JSON.stringify({ error: err.message }, null, 2) : `skilletor: ${err.message}`);
    printText(process.stderr, `skilletor: ${err.message}`);
    return 1;
  }
}
function readStdin() {
  return new Promise((resolve) => {
    let data = "";
    if (process.stdin.isTTY) {
      resolve("");
      return;
    }
    process.stdin.setEncoding("utf8");
    process.stdin.on("data", (chunk) => data += chunk);
    process.stdin.on("end", () => resolve(data));
    process.stdin.on("error", () => resolve(data));
  });
}
function hookHost(args) {
  const at = args.indexOf("--harness");
  if (at !== -1)
    return args[at + 1];
  const legacy = args.find((x) => x.startsWith("--harness="));
  if (legacy !== undefined)
    return legacy.slice(10);
  return args[1];
}
function setupFailed(err) {
  return { systemMessage: displaySafe(`skilletor: ${err.message}`) };
}
function hookContext(harness) {
  const home = os2.homedir();
  const hostProject = harness === "codex" ? undefined : process.env.CLAUDE_PROJECT_DIR;
  const projectDir = process.env.SKILLETOR_PROJECT_DIR || hostProject || undefined;
  const ctx = {
    home,
    projectDir,
    stateRoot: join18(claudeConfigDirOf(home), "skilletor"),
    binPath: fileURLToPath2(import.meta.url)
  };
  if (harness === "codex" || harness === "hermes")
    ctx.harness = harness;
  return ctx;
}
var HOOK_MAX_INPUT_BYTES = 16 * 1024 * 1024;
function processCwd() {
  try {
    return process.cwd();
  } catch {
    return "";
  }
}
function runHostHook(event, harness) {
  return main(hostHookOptions(event, harness));
}
function servedBySdk(event, harness) {
  return event !== undefined && Object.hasOwn(HOST_EVENTS, event) && harness !== "hermes" && !(harness === "codex" && event === "cwd-changed");
}
function hookOptions(argv) {
  if (argv[0] !== "hook")
    return null;
  const rest = argv.slice(1);
  const harness = hookHost(rest);
  const event = rest[0];
  return servedBySdk(event, harness) ? hostHookOptions(event, harness) : null;
}
function hostHookOptions(event, harness) {
  const expected = HOST_EVENTS[event].name;
  return {
    codec: harness === "codex" ? codex : claudeCode,
    onFailure: "silent",
    maxInputBytes: HOOK_MAX_INPUT_BYTES,
    cwd: processCwd(),
    handler: async ({ invocation }) => {
      const got = invocation.event.nativeName;
      if (got !== expected) {
        throw new AgentRuntimeError("HOOK_INPUT_INVALID", "handler", `hook ${event} expects a ${expected} payload, got ${JSON.stringify(got)}`);
      }
      let out;
      try {
        out = await runHook(event, invocation.native.input, hookContext(harness));
      } catch (err) {
        out = setupFailed(err);
      }
      return hookEffects(out, event);
    }
  };
}
async function runHookCommand(args) {
  try {
    const event = args[0];
    const harness = hookHost(args);
    if (!event)
      return 0;
    if (servedBySdk(event, harness)) {
      return await runHostHook(event, harness);
    }
    let input = {};
    try {
      const raw = await readStdin();
      if (raw.trim())
        input = hookInputOf(JSON.parse(raw));
    } catch {}
    const out = await runHook(event, input, hookContext(harness));
    if (out.systemMessage || out.hookSpecificOutput) {
      process.stdout.write(JSON.stringify(out) + `
`);
    }
  } catch (err) {
    process.stdout.write(JSON.stringify(setupFailed(err)) + `
`);
  }
  return 0;
}
function isEntryPoint() {
  const argv1 = process.argv[1];
  if (!argv1)
    return false;
  const self = fileURLToPath2(import.meta.url);
  try {
    return realpathSync3(argv1) === realpathSync3(self);
  } catch {
    return argv1 === self;
  }
}
if (isEntryPoint()) {
  run(process.argv.slice(2)).then((code) => process.exit(code), (err) => {
    printText(process.stderr, `skilletor: ${err?.stack ?? err}`);
    process.exit(1);
  });
}
export {
  hookOptions,
  run
};
