if (typeof window === "undefined") self.window = self;
"use strict";
(() => {
  var __create = Object.create;
  var __defProp = Object.defineProperty;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getProtoOf = Object.getPrototypeOf;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
    get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
  }) : x)(function(x) {
    if (typeof require !== "undefined") return require.apply(this, arguments);
    throw Error('Dynamic require of "' + x + '" is not supported');
  });
  var __copyProps = (to, from, except, desc) => {
    if (from && typeof from === "object" || typeof from === "function") {
      for (let key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(to, key) && key !== except)
          __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
    }
    return to;
  };
  var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
    // If the importer is in node compatibility mode or this is not an ESM
    // file that has been converted to a CommonJS file using a Babel-
    // compatible transform (i.e. "__esModule" has not been set), then set
    // "default" to the CommonJS "module.exports" for node compatibility.
    isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
    mod
  ));

  // src/main/js/wasm-gc-runtime/runtime.ts
  var globalsCache = /* @__PURE__ */ new Map();
  var exceptionFrameRegex = /.+:wasm-function\[[0-9]+]:0x([0-9a-f]+).*/;
  function getGlobalName(name) {
    let result = globalsCache.get(name);
    if (typeof result === "undefined") {
      result = new Function("return " + name + ";");
      globalsCache.set(name, result);
    }
    return result();
  }
  function setGlobalName(name, value) {
    new Function("value", name + " = value;")(value);
  }
  function defaults(imports, userExports, stringBuiltins, onExit) {
    const context = {
      exports: null,
      userExports,
      stackDeobfuscator: null,
      killedWithCode: null,
      onExit: onExit ?? null
    };
    if (!stringBuiltins) {
      stringImports(imports);
    }
    dateImports(imports);
    consoleImports(imports);
    coreImports(imports, context);
    asyncImports(imports, context);
    jsoImports(imports, context, stringBuiltins);
    imports.teavmMath = Math;
    return {
      supplyExports(exports) {
        context.exports = exports;
      },
      supplyStackDeobfuscator(deobfuscator) {
        context.stackDeobfuscator = deobfuscator;
      },
      get killedWithCode() {
        return context.killedWithCode;
      }
    };
  }
  var javaExceptionSymbol = /* @__PURE__ */ Symbol("javaException");
  var ExitError = class extends Error {
    exitCode;
    constructor(exitCode) {
      super("TeaVM module was terminated with exit code " + exitCode);
      this.name = "TeaVMExitError";
      this.exitCode = exitCode;
    }
  };
  function terminatedError(context) {
    return new ExitError(context.killedWithCode);
  }
  function checkAlive(context) {
    if (context.killedWithCode !== null) {
      throw terminatedError(context);
    }
  }
  var JavaError = class extends Error {
    #context;
    [javaExceptionSymbol];
    constructor(context, javaException) {
      super();
      this.#context = context;
      this[javaExceptionSymbol] = javaException;
      context.exports["teavm.setJsException"](javaException, this);
    }
    get message() {
      if (this.#context.killedWithCode !== null) {
        return "(could not fetch message, module was terminated)";
      }
      const exceptionMessage = this.#context.exports["teavm.exceptionMessage"];
      const stringToJs = this.#context.exports["teavm.stringToJs"];
      if (typeof exceptionMessage === "function" && typeof stringToJs === "function") {
        const msg = exceptionMessage(this[javaExceptionSymbol]);
        if (msg != null) {
          return stringToJs(msg);
        }
      }
      return "(could not fetch message)";
    }
  };
  function stringImports(imports) {
    imports["wasm:js-string"] = {
      fromCharCode: (code) => String.fromCharCode(code),
      fromCharCodeArray: () => {
        throw new Error("Not supported");
      },
      intoCharCodeArray: () => {
        throw new Error("Not supported");
      },
      concat: (first, second) => first + second,
      charCodeAt: (string, index) => string.charCodeAt(index),
      length: (s) => s.length,
      substring: (s, start, end) => s.substring(start, end)
    };
  }
  function dateImports(imports) {
    imports.teavmDate = {
      currentTimeMillis: () => (/* @__PURE__ */ new Date()).getTime(),
      dateToString: (timestamp) => new Date(timestamp).toString(),
      getYear: (timestamp) => new Date(timestamp).getFullYear(),
      setYear(timestamp, year) {
        const date = new Date(timestamp);
        date.setFullYear(year);
        return date.getTime();
      },
      getMonth: (timestamp) => new Date(timestamp).getMonth(),
      setMonth(timestamp, month) {
        const date = new Date(timestamp);
        date.setMonth(month);
        return date.getTime();
      },
      getDate: (timestamp) => new Date(timestamp).getDate(),
      setDate(timestamp, value) {
        const date = new Date(timestamp);
        date.setDate(value);
        return date.getTime();
      },
      create: (year, month, date, hrs, min, sec) => new Date(year, month, date, hrs, min, sec).getTime(),
      createFromUTC: (year, month, date, hrs, min, sec) => Date.UTC(year, month, date, hrs, min, sec)
    };
  }
  function consoleImports(imports) {
    let stderr = "";
    let stdout = "";
    imports.teavmConsole = {
      putcharStderr(c) {
        if (c === 10) {
          console.error(stderr);
          stderr = "";
        } else {
          stderr += String.fromCharCode(c);
        }
      },
      putcharStdout(c) {
        if (c === 10) {
          console.log(stdout);
          stdout = "";
        } else {
          stdout += String.fromCharCode(c);
        }
      }
    };
  }
  function align(address, shift) {
    return (address - 1 >> shift) + 1 << shift;
  }
  async function linkImports(imports, options, module, emscriptenModules) {
    const memoryOptions = options.memory ?? {};
    const memDefaults = module ? getMemoryDefaults(module) : {};
    let memoryInstance = memoryOptions.external;
    const stackSize = options.stack ?? 2 * (1 << 20);
    let ptr = memDefaults.dataSize ?? 0;
    let tablePtr = 0;
    for (const emscriptenModule of emscriptenModules) {
      const dylinkInfo = extractDylinkInfo(emscriptenModule.wasmModule);
      const memSize = dylinkInfo.memorySize ?? 0;
      const memAlign = dylinkInfo.memoryAlignment ?? 1;
      const tableSize = dylinkInfo.tableSize ?? 0;
      const tableAlign = dylinkInfo.tableAlignment ?? 1;
      if (memSize > 0) {
        ptr = align(ptr, memAlign);
        emscriptenModule.memoryOffset = ptr;
        ptr += memSize;
      }
      if (tableSize > 0) {
        tablePtr = align(tablePtr, tableAlign);
        emscriptenModule.tableOffset = tablePtr;
        tablePtr += tableSize;
      }
    }
    let stackPtr = -1;
    let stackLow = -1;
    let stackHigh = -1;
    if (emscriptenModules.length > 0) {
      ptr = align(ptr, 4);
      stackPtr = ptr;
      stackLow = ptr;
      ptr += stackSize;
      ptr = align(ptr, 4);
      stackHigh = ptr;
    }
    let maxSize = memoryOptions.maxSize;
    ptr = align(ptr, 8);
    const heapOffset = ptr;
    if (!memoryInstance) {
      const minSize = memDefaults.min ?? 0;
      ptr += minSize;
      ptr = Math.max(ptr, memoryOptions.minSize ?? 0);
      const shared = memoryOptions.shared ?? memDefaults.shared ?? false;
      maxSize ??= (1 << 31) - 1 | 0;
      const initialPages = Math.max(minSize, emscriptenModules.length === 0 ? 1 : 256);
      const maxPages = shared ? initialPages : (maxSize - 1 >> 16) + 1;
      memoryInstance = new WebAssembly.Memory({
        shared,
        initial: initialPages,
        maximum: maxPages
      });
    }
    const tableInstance = tablePtr > 0 ? new WebAssembly.Table({ initial: tablePtr, element: "anyfunc" }) : null;
    imports.env = { memory: memoryInstance };
    imports.teavmMemory = {
      linearMemory() {
        return memoryInstance.buffer;
      },
      notifyHeapResized: memoryOptions.onResize ?? function() {
      },
      heapOffset: new WebAssembly.Global({ value: "i32", mutable: false }, heapOffset),
      maxSize: new WebAssembly.Global({ value: "i32", mutable: false }, maxSize)
    };
    const allocator = { malloc: null, free: null, realloc: null };
    await Promise.all(emscriptenModules.map(async ({ name, wasmModule, jsLoader, tableOffset, memoryOffset }) => {
      const loadedEmscripten = await jsLoader({
        wasmMemory: memoryInstance,
        instantiateWasm(emscriptenImports, successCallback) {
          emscriptenImports.env = {
            memory: memoryInstance,
            malloc: (size) => allocator.malloc(size),
            free: (p) => allocator.free(p),
            realloc: (p, newSize) => allocator.realloc(p, newSize),
            __indirect_function_table: tableInstance,
            __memory_base: new WebAssembly.Global({ value: "i32", mutable: false }, memoryOffset ?? 0),
            __table_base: new WebAssembly.Global({ value: "i32", mutable: false }, tableOffset ?? 0),
            __stack_pointer: new WebAssembly.Global({ value: "i32", mutable: true }, stackPtr)
          };
          emscriptenImports["GOT.mem"] = {
            __stack_low: new WebAssembly.Global({ value: "i32", mutable: true }, stackLow),
            __stack_high: new WebAssembly.Global({ value: "i32", mutable: true }, stackHigh)
          };
          WebAssembly.instantiate(wasmModule, emscriptenImports).then(successCallback);
        }
      });
      const importObj = {};
      for (const { name: exportName, kind: exportKind } of WebAssembly.Module.exports(wasmModule)) {
        if (exportKind === "function") {
          const fn = loadedEmscripten["_" + exportName];
          if (typeof fn === "function") {
            importObj[exportName] = fn;
          }
        }
      }
      imports[name] = importObj;
    }));
    return allocator;
  }
  var ReaderHelper = class {
    ptr = 0;
    array;
    constructor(array) {
      this.array = array;
    }
    readVarInt() {
      let result = 0;
      let shift = 0;
      while (true) {
        const b = this.array[this.ptr++];
        result |= (b & 127) << shift;
        if ((b & 128) === 0) {
          return result;
        }
        shift += 7;
      }
    }
  };
  function extractDylinkInfo(module) {
    const sections = WebAssembly.Module.customSections(module, "dylink.0");
    if (sections.length !== 1) {
      return {};
    }
    const section = new ReaderHelper(new Int8Array(sections[0]));
    const dylinkInfo = {};
    while (section.ptr < section.array.length) {
      const subsectionType = section.array[section.ptr++];
      const nextSubsection = section.ptr + section.readVarInt();
      switch (subsectionType) {
        case 1:
          dylinkInfo.memorySize = section.readVarInt();
          dylinkInfo.memoryAlignment = section.readVarInt();
          dylinkInfo.tableSize = section.readVarInt();
          dylinkInfo.tableAlignment = section.readVarInt();
          break;
      }
      section.ptr = nextSubsection;
    }
    return dylinkInfo;
  }
  function coreImports(imports, context) {
    const finalizationRegistry = new FinalizationRegistry((heldValue) => {
      if (context.killedWithCode !== null) {
        return;
      }
      const ref = heldValue.ref.deref();
      const report = context.exports["teavm.reportGarbageCollectedValue"];
      if (ref !== void 0 && typeof report !== "undefined") {
        report(heldValue.queue, ref);
      }
    });
    const referenceRegistry = new FinalizationRegistry((token) => {
      finalizationRegistry.unregister(token);
    });
    const stringFinalizationRegistry = new FinalizationRegistry((heldValue) => {
      if (context.killedWithCode !== null) {
        return;
      }
      const report = context.exports?.["teavm.reportGarbageCollectedString"];
      if (typeof report === "function") {
        report(heldValue);
      }
    });
    imports.teavm = {
      createWeakRef(value, ref, queue) {
        const weakRef = new WeakRef(value);
        if (queue !== null) {
          finalizationRegistry.register(value, { ref: new WeakRef(ref), queue }, weakRef);
          referenceRegistry.register(ref, weakRef, weakRef);
        }
        return weakRef;
      },
      clearWeakRef(weakRef) {
        if (weakRef !== null) {
          finalizationRegistry.unregister(weakRef);
          referenceRegistry.unregister(weakRef);
        }
      },
      deref: (weakRef) => {
        const result = weakRef.deref();
        return result !== void 0 ? result : null;
      },
      createStringWeakRef(value, heldValue) {
        stringFinalizationRegistry.register(value, heldValue);
        return new WeakRef(value);
      },
      stringDeref: (weakRef) => weakRef.deref(),
      takeStackTrace(exceptionClassName) {
        const stack = new Error().stack ?? "";
        const addresses = [];
        for (const line of stack.split("\n")) {
          const match = exceptionFrameRegex.exec(line);
          if (match !== null && match.length >= 2) {
            addresses.push(parseInt(match[1], 16));
          }
        }
        return {
          getStack() {
            let result;
            if (context.stackDeobfuscator) {
              try {
                result = context.stackDeobfuscator(addresses);
              } catch (e) {
                console.warn("Could not deobfuscate stack", e);
              }
            }
            if (!result) {
              result = addresses.map((address) => ({
                className: "java.lang.Throwable$FakeClass",
                method: "fakeMethod",
                file: "Throwable.java",
                line: address
              }));
            } else if (exceptionClassName !== null) {
              if (result.length > 0 && result[0].className === "java.lang.Throwable" && result[0].method === "fillInStackTrace") {
                result.shift();
              }
              let foundIndex = -1;
              for (let i = 0; i < result.length; ++i) {
                if (result[i].method !== "<init>") {
                  break;
                }
                if (result[i].className === exceptionClassName) {
                  foundIndex = i + 1;
                  break;
                }
              }
              if (foundIndex >= 0) {
                result.splice(0, foundIndex);
              }
            }
            return result;
          }
        };
      },
      decorateException(javaException) {
        new JavaError(context, javaException);
      },
      kill(code) {
        if (context.killedWithCode !== null) {
          return;
        }
        context.killedWithCode = code;
        if (context.onExit !== null) {
          context.onExit(code);
        }
      }
    };
  }
  function asyncImports(imports, context) {
    imports.teavmAsync = {
      offer(instance, fn, time) {
        const dt = Math.max(0, time - Date.now());
        return setTimeout(() => {
          if (context.killedWithCode !== null) {
            return;
          }
          try {
            fn(instance);
          } catch (e) {
            if (context.killedWithCode === null) {
              throw e;
            }
          }
        }, dt);
      },
      kill(id) {
        clearTimeout(id);
      }
    };
  }
  function getMemoryDefaults(module) {
    const sections = WebAssembly.Module.customSections(module, "teavm.memoryRequirements");
    if (sections.length !== 1) {
      return {};
    }
    return JSON.parse(new TextDecoder().decode(sections[0]));
  }
  function jsoImports(imports, context, stringBuiltins) {
    const javaObjectSymbol = /* @__PURE__ */ Symbol("javaObject");
    const functionsSymbol = /* @__PURE__ */ Symbol("functions");
    const functionOriginSymbol = /* @__PURE__ */ Symbol("functionOrigin");
    const wrapperCallMarkerSymbol = /* @__PURE__ */ Symbol("wrapperCallMarker");
    const jsWrappers = /* @__PURE__ */ new WeakMap();
    const javaWrappers = /* @__PURE__ */ new WeakMap();
    const primitiveWrappers = /* @__PURE__ */ new Map();
    const primitiveFinalization = new FinalizationRegistry((token) => primitiveWrappers.delete(token));
    const hashCodes = /* @__PURE__ */ new WeakMap();
    let lastHashCode = 2463534242;
    const nextHashCode = () => {
      let x = lastHashCode;
      x ^= x << 13;
      x ^= x >>> 17;
      x ^= x << 5;
      lastHashCode = x;
      return x;
    };
    function identity(value) {
      return value;
    }
    function sanitizeName(str) {
      let result = "";
      const firstChar = str.charAt(0);
      result += isIdentifierStart(firstChar) ? firstChar : "_";
      for (let i = 1; i < str.length; ++i) {
        const c = str.charAt(i);
        result += isIdentifierPart(c) ? c : "_";
      }
      return result;
    }
    function isIdentifierStart(s) {
      return s >= "A" && s <= "Z" || s >= "a" && s <= "z" || s === "_" || s === "$";
    }
    function isIdentifierPart(s) {
      return isIdentifierStart(s) || s >= "0" && s <= "9";
    }
    function setProperty(obj, prop, value) {
      if (obj === null) {
        setGlobalName(prop, value);
      } else {
        obj[prop] = value;
      }
    }
    function javaExceptionToJs(e) {
      if (e instanceof WebAssembly.Exception) {
        const tag = context.exports["teavm.javaException"];
        const getJsException = context.exports["teavm.getJsException"];
        if (e.is(tag)) {
          const javaException = e.getArg(tag, 0);
          const extracted = extractException(javaException);
          if (extracted !== null) {
            return extracted;
          }
          let wrapper = getJsException(javaException);
          if (typeof wrapper === "undefined") {
            wrapper = new JavaError(context, javaException);
          }
          return wrapper;
        }
      }
      return e;
    }
    function jsExceptionAsJava(e) {
      if (javaExceptionSymbol in e) {
        return e[javaExceptionSymbol];
      } else {
        return context.exports["teavm.js.wrapException"](e);
      }
    }
    function rethrowJsAsJava(e) {
      context.exports["teavm.js.throwException"](jsExceptionAsJava(e));
      throw e;
    }
    function extractException(e) {
      return context.exports["teavm.js.extractException"](e);
    }
    function rethrowJavaAsJs(e) {
      if (context.killedWithCode !== null) {
        throw terminatedError(context);
      }
      throw javaExceptionToJs(e);
    }
    const checkAliveFn = () => checkAlive(context);
    function getProperty(obj, prop) {
      try {
        return obj !== null ? obj[prop] : getGlobalName(prop);
      } catch (e) {
        rethrowJsAsJava(e);
      }
    }
    function defineFunction(fn, vararg) {
      const params = [];
      const paramsForString = [];
      for (let i = 0; i < fn.length; ++i) {
        const name = "p" + i;
        params.push(name);
        paramsForString.push(name);
      }
      if (vararg) {
        const last = paramsForString.length - 1;
        paramsForString[last] = "..." + paramsForString[last];
      }
      const paramsAsString = paramsForString.join(", ");
      return new Function(
        "rethrowJavaAsJs",
        "checkAlive",
        "fn",
        `return function(${paramsAsString}) {
    checkAlive();
    try {
        return fn(${params.join(", ")});
    } catch (e) {
        rethrowJavaAsJs(e);
    }
};`
      )(rethrowJavaAsJs, checkAliveFn, fn);
    }
    function renameConstructor(name, c) {
      return new Function(
        "constructor",
        `return function ${name}(marker, javaObject) {
    return constructor.call(this, marker, javaObject);
}
`
      )(c);
    }
    imports.teavmJso = {
      stringBuiltinsSupported: () => stringBuiltins,
      isUndefined: (o) => typeof o === "undefined",
      emptyArray: () => [],
      appendToArray: (array, e) => array.push(e),
      unwrapBoolean: (value) => value ? 1 : 0,
      wrapBoolean: (value) => !!value,
      getProperty,
      setProperty,
      setPropertyPure: setProperty,
      global(name) {
        try {
          return getGlobalName(name);
        } catch (e) {
          rethrowJsAsJava(e);
        }
      },
      createClass(name, parent, constructor) {
        name = sanitizeName(name ?? "JavaObject");
        let action;
        const fn = renameConstructor(name, function javajava(marker, javaObject) {
          if (marker === wrapperCallMarkerSymbol) {
            action.call(this, javaObject);
          } else if (constructor === null) {
            throw new Error("This class can't be instantiated directly");
          } else {
            checkAlive(context);
            try {
              return constructor.apply(null, arguments);
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          }
        });
        if (parent === null) {
          action = function(javaObject) {
            this[javaObjectSymbol] = javaObject;
            this[functionsSymbol] = null;
          };
        } else {
          action = function(javaObject) {
            parent.call(this, javaObject);
          };
        }
        fn.prototype = Object.create(parent ? parent.prototype : Object.prototype);
        fn.prototype.constructor = fn;
        const boundFn = renameConstructor(name, function(javaObject) {
          return fn.call(this, wrapperCallMarkerSymbol, javaObject);
        });
        boundFn[wrapperCallMarkerSymbol] = fn;
        boundFn.prototype = fn.prototype;
        return boundFn;
      },
      exportClass(cls) {
        return cls[wrapperCallMarkerSymbol];
      },
      defineMethod(cls, name, fn, vararg) {
        const params = [];
        const paramsForString = [];
        for (let i = 1; i < fn.length; ++i) {
          const p = "p" + i;
          params.push(p);
          paramsForString.push(p);
        }
        if (vararg) {
          const last = paramsForString.length - 1;
          paramsForString[last] = "..." + paramsForString[last];
        }
        const paramsAsString = paramsForString.join(", ");
        cls.prototype[name] = new Function(
          "rethrowJavaAsJs",
          "checkAlive",
          "fn",
          `return function(${paramsAsString}) {
    checkAlive();
    try {
        return fn(${["this", ...params].join(", ")});
    } catch (e) {
        rethrowJavaAsJs(e);
    }
};`
        )(rethrowJavaAsJs, checkAliveFn, fn);
      },
      defineStaticMethod(cls, name, fn, vararg) {
        cls[name] = defineFunction(fn, vararg);
      },
      defineFunction,
      defineProperty(cls, name, getFn, setFn) {
        const descriptor = {
          get() {
            checkAlive(context);
            try {
              return getFn(this);
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          }
        };
        if (setFn !== null) {
          descriptor.set = function(value) {
            checkAlive(context);
            try {
              setFn(this, value);
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          };
        }
        Object.defineProperty(cls.prototype, name, descriptor);
      },
      defineStaticProperty(cls, name, getFn, setFn) {
        const descriptor = {
          get() {
            checkAlive(context);
            try {
              return getFn();
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          }
        };
        if (setFn !== null) {
          descriptor.set = function(value) {
            checkAlive(context);
            try {
              setFn(value);
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          };
        }
        Object.defineProperty(cls, name, descriptor);
      },
      javaObjectToJS(instance, cls) {
        if (instance === null) {
          return null;
        }
        const existing = jsWrappers.get(instance);
        if (typeof existing != "undefined") {
          const result = existing.deref();
          if (typeof result !== "undefined") {
            return result;
          }
        }
        const obj = new cls(instance);
        jsWrappers.set(instance, new WeakRef(obj));
        return obj;
      },
      unwrapJavaObject(instance) {
        return instance[javaObjectSymbol];
      },
      asFunction(instance, propertyName) {
        if (instance === null || instance === void 0) {
          return null;
        }
        let functions = instance[functionsSymbol];
        if (functions === null) {
          functions = /* @__PURE__ */ Object.create(null);
          instance[functionsSymbol] = functions;
        }
        let result = functions[propertyName];
        if (typeof result !== "function") {
          result = function() {
            return instance[propertyName].apply(instance, arguments);
          };
          result[functionOriginSymbol] = instance;
          functions[propertyName] = result;
        }
        return result;
      },
      functionAsObject(fn, property) {
        if (fn === null || fn === void 0) {
          return null;
        }
        const origin = fn[functionOriginSymbol];
        if (typeof origin !== "undefined") {
          const functions = origin[functionsSymbol];
          if (functions !== void 0 && functions[property] === fn) {
            return origin;
          }
        }
        return {
          [property]: function(...args) {
            try {
              return fn(...args);
            } catch (e) {
              rethrowJavaAsJs(e);
            }
          }
        };
      },
      wrapObject(obj) {
        if (obj === null) {
          return null;
        }
        if (typeof obj === "object" || typeof obj === "function" || typeof obj === "symbol") {
          const asRecord = obj;
          let result = asRecord[javaObjectSymbol];
          if (typeof result === "object") {
            return result;
          }
          result = javaWrappers.get(obj)?.deref();
          if (result !== void 0) {
            return result;
          }
          result = context.exports["teavm.jso.createWrapper"](obj);
          javaWrappers.set(obj, new WeakRef(result));
          return result;
        } else {
          let result = primitiveWrappers.get(obj)?.deref();
          if (result !== void 0) {
            return result;
          }
          result = context.exports["teavm.jso.createWrapper"](obj);
          primitiveWrappers.set(obj, new WeakRef(result));
          primitiveFinalization.register(result, obj);
          return result;
        }
      },
      isPrimitive: (value, type) => typeof value === type || value === null,
      instanceOf: (value, type) => value instanceof type,
      instanceOfOrNull: (value, type) => value === null || value instanceof type,
      sameRef: (a, b) => a === b,
      hashCode: (obj) => {
        if (typeof obj === "object" || typeof obj === "function" || typeof obj === "symbol") {
          let code = hashCodes.get(obj);
          if (typeof code === "number") {
            return code;
          }
          code = nextHashCode();
          hashCodes.set(obj, code);
          return code;
        } else if (typeof obj === "number") {
          return obj | 0;
        } else if (typeof obj === "bigint") {
          return Number(BigInt.asIntN(32, obj));
        } else if (typeof obj === "boolean") {
          return obj ? 1 : 0;
        } else {
          return 0;
        }
      },
      apply: (instance, method, args) => {
        try {
          if (instance === null) {
            const fn = getGlobalName(method);
            return fn(...args);
          } else {
            return instance[method](...args);
          }
        } catch (e) {
          rethrowJsAsJava(e);
        }
      },
      concatArray: (a, b) => [...a, ...b],
      getJavaException: (e) => e[javaExceptionSymbol],
      getJSException: (e) => {
        const getJsException = context.exports["teavm.getJsException"];
        return getJsException(e);
      },
      jsExports: () => context.userExports
    };
    for (const name of [
      "wrapByte",
      "wrapShort",
      "wrapChar",
      "wrapInt",
      "wrapLong",
      "wrapFloat",
      "wrapDouble",
      "unwrapByte",
      "unwrapShort",
      "unwrapChar",
      "unwrapInt",
      "unwrapLong",
      "unwrapFloat",
      "unwrapDouble"
    ]) {
      imports.teavmJso[name] = identity;
    }
    function wrapCallFromJavaToJs(call) {
      try {
        return call();
      } catch (e) {
        rethrowJsAsJava(e);
      }
    }
    const argumentList = [];
    for (let i = 0; i < 32; ++i) {
      const args = argumentList.length === 0 ? "" : argumentList.join(", ");
      const argsAndBody = [...argumentList, "body"].join(", ");
      imports.teavmJso["createFunction" + i] = new Function(
        "wrapCallFromJavaToJs",
        ...argumentList,
        "body",
        `return new Function('wrapCallFromJavaToJs', ${argsAndBody}).bind(this, wrapCallFromJavaToJs);`
      ).bind(null, wrapCallFromJavaToJs);
      imports.teavmJso["bindFunction" + i] = (f, ...bindArgs) => f.bind(null, ...bindArgs);
      imports.teavmJso["callFunction" + i] = new Function(
        "rethrowJsAsJava",
        "fn",
        ...argumentList,
        `try {
    return fn(${args});
} catch (e) {
    rethrowJsAsJava(e);
}`
      ).bind(null, rethrowJsAsJava);
      imports.teavmJso["callMethod" + i] = new Function(
        "rethrowJsAsJava",
        "getGlobalName",
        "instance",
        "method",
        ...argumentList,
        `try {
    return instance !== null
        ? instance[method](${args})
        : getGlobalName(method)(${args});
} catch (e) {
    rethrowJsAsJava(e);
}`
      ).bind(null, rethrowJsAsJava, getGlobalName);
      imports.teavmJso["construct" + i] = new Function(
        "rethrowJsAsJava",
        "constructor",
        ...argumentList,
        `try {
    return new constructor(${args});
} catch (e) {
    rethrowJsAsJava(e);
}`
      ).bind(null, rethrowJsAsJava);
      imports.teavmJso["arrayOf" + i] = new Function(
        ...argumentList,
        "return [" + args + "]"
      );
      argumentList.push("p" + (i + 1));
    }
  }
  function wrapImport(importObj) {
    return new Proxy(importObj, {
      get(target, prop) {
        const result = target[prop];
        return new WebAssembly.Global({ value: "externref", mutable: false }, result);
      }
    });
  }
  async function wrapImports(wasmModule, imports) {
    const promises = [];
    const propertiesToAdd = {};
    for (const { module, name } of extractImports(wasmModule)) {
      if (module in imports) {
        continue;
      }
      let names = propertiesToAdd[module];
      if (names === void 0) {
        const namesByModule = [];
        names = namesByModule;
        propertiesToAdd[module] = names;
        promises.push((async () => {
          const moduleInstance = await import(module);
          const importsByModule = {};
          for (const n of namesByModule) {
            const importedName = n === "__self__" ? moduleInstance : moduleInstance[n];
            importsByModule[n] = new WebAssembly.Global(
              { value: "externref", mutable: false },
              importedName
            );
          }
          imports[module] = importsByModule;
        })());
      }
      names.push(name);
    }
    if (promises.length === 0) {
      return;
    }
    await Promise.all(promises);
  }
  function extractImports(module) {
    const sections = WebAssembly.Module.customSections(module, "teavm.imports");
    if (sections.length !== 1) {
      return WebAssembly.Module.imports(module).filter((importDecl) => importDecl.kind === "global");
    }
    return JSON.parse(new TextDecoder().decode(sections[0]));
  }
  async function load(src, options) {
    if (!options) {
      options = {};
    }
    const isNodeJs = options.nodejs || typeof process !== "undefined";
    const emscriptenModulePaths = options.emscriptenModules ?? {};
    const deobfuscatorOptions = options.stackDeobfuscator ?? {};
    const debugInfoLocation = deobfuscatorOptions.infoLocation ?? "auto";
    const compilationPromise = compileModule(src, isNodeJs);
    const [deobfuscatorFactory, module, debugInfo, emscriptenModules] = await Promise.all([
      deobfuscatorOptions.enabled ? getDeobfuscator(src, deobfuscatorOptions, isNodeJs) : Promise.resolve(null),
      compilationPromise,
      fetchExternalDebugInfo(src, debugInfoLocation, deobfuscatorOptions, isNodeJs),
      loadEmscriptenModules(emscriptenModulePaths, isNodeJs)
    ]);
    const importObj = {};
    const userExports = {};
    const onExit = isNodeJs ? (code) => process.exit(code) : options.onExit;
    const defaultsResult = defaults(importObj, userExports, await hasStringBuiltins(), onExit);
    const allocator = await linkImports(importObj, options, module, emscriptenModules);
    if (typeof options.installImports !== "undefined") {
      options.installImports(importObj);
    }
    if (!options.noAutoImports) {
      await wrapImports(module, importObj);
    }
    const instance = await WebAssembly.instantiate(module, importObj);
    allocator.malloc = instance.exports["teavm.malloc"];
    allocator.free = instance.exports["teavm.free"];
    allocator.realloc = instance.exports["teavm.realloc"];
    defaultsResult.supplyExports(instance.exports);
    if (deobfuscatorFactory) {
      const moduleToPass = debugInfoLocation === "auto" || debugInfoLocation === "embedded" ? module : null;
      const deobfuscator = createDeobfuscator(moduleToPass, debugInfo, deobfuscatorFactory);
      if (deobfuscator !== null) {
        defaultsResult.supplyStackDeobfuscator(deobfuscator);
      }
    }
    const teavm = {
      exports: userExports,
      instance,
      module,
      get killedWithCode() {
        return defaultsResult.killedWithCode;
      }
    };
    for (const key in instance.exports) {
      const exportObj = instance.exports[key];
      if (exportObj instanceof WebAssembly.Global) {
        Object.defineProperty(userExports, key, {
          get: () => exportObj.value
        });
      }
    }
    return teavm;
  }
  async function compileModule(src, isNodeJs) {
    if (typeof src !== "string") {
      return await WebAssembly.compile(src, { builtins: ["js-string"] });
    }
    const [response, close] = await openPath(src, isNodeJs);
    const result = await WebAssembly.compileStreaming(response, { builtins: ["js-string"] });
    close();
    return result;
  }
  var hasStringBuiltinsPromise = null;
  function hasStringBuiltins() {
    if (hasStringBuiltinsPromise === null) {
      hasStringBuiltinsPromise = (async () => {
        const bytes = new Int8Array([
          0,
          97,
          115,
          109,
          1,
          0,
          0,
          0,
          1,
          7,
          1,
          96,
          1,
          127,
          1,
          100,
          111,
          2,
          31,
          1,
          14,
          119,
          97,
          115,
          109,
          58,
          106,
          115,
          45,
          115,
          116,
          114,
          105,
          110,
          103,
          12,
          102,
          114,
          111,
          109,
          67,
          104,
          97,
          114,
          67,
          111,
          100,
          101,
          0,
          0,
          3,
          1,
          0,
          5,
          4,
          1,
          1,
          0,
          0,
          7,
          10,
          1,
          6,
          109,
          101,
          109,
          111,
          114,
          121,
          2,
          0,
          10,
          -127,
          -128,
          -128,
          0,
          0
        ]);
        try {
          const response = new Response(bytes, {
            headers: { "Content-Type": "application/wasm" }
          });
          const module = await WebAssembly.compileStreaming(response, { builtins: ["js-string"] });
          await WebAssembly.instantiate(module, {});
          return true;
        } catch (e) {
          return false;
        }
      })();
    }
    return hasStringBuiltinsPromise;
  }
  async function getDeobfuscator(path, options, isNodeJs) {
    if (typeof path !== "string" && !options.path) {
      return null;
    }
    try {
      const importObj = {};
      const module = await compileModule(options.path ?? `${path}-deobfuscator.wasm`, isNodeJs);
      const defaultsResult = defaults(importObj, {}, await hasStringBuiltins());
      await linkImports(importObj, {}, module, []);
      const instance = await WebAssembly.instantiate(module, importObj);
      defaultsResult.supplyExports(instance.exports);
      return instance;
    } catch (e) {
      console.warn("Could not load deobfuscator", e);
      return null;
    }
  }
  async function openPath(src, isNodeJs) {
    if (!isNodeJs) {
      const response = await fetch(src);
      return [response, () => {
      }];
    } else {
      const fs = await importNodeFs();
      const fileHandle = await fs.open(src, "r");
      const stream = await fileHandle.readableWebStream();
      const response = new Response(stream, {
        headers: { "Content-Type": "application/wasm" }
      });
      return [response, () => fileHandle.close()];
    }
  }
  var nodeFsImportObject;
  async function importNodeFs() {
    if (!nodeFsImportObject) {
      nodeFsImportObject = import("node:fs/promises");
    }
    return await nodeFsImportObject;
  }
  function createDeobfuscator(module, externalData, deobfuscatorFactory) {
    let deobfuscator = null;
    let deobfuscatorInitialized = false;
    function ensureDeobfuscator() {
      if (!deobfuscatorInitialized) {
        deobfuscatorInitialized = true;
        if (externalData !== null) {
          try {
            deobfuscator = deobfuscatorFactory.exports["createFromExternalFile"].value(externalData);
          } catch (e) {
            console.warn("Could not load create deobfuscator", e);
          }
        }
        if (deobfuscator == null && module !== null) {
          try {
            deobfuscator = deobfuscatorFactory.exports["createForModule"].value(module);
          } catch (e) {
            console.warn("Could not create deobfuscator from module data", e);
          }
        }
      }
    }
    return (addresses) => {
      ensureDeobfuscator();
      return deobfuscator !== null ? deobfuscator.deobfuscate(addresses) : [];
    };
  }
  async function fetchExternalDebugInfo(path, debugInfoLocation, options, isNodeJs) {
    if (!options.enabled) {
      return null;
    }
    if (typeof path !== "string" && !options.externalInfoPath) {
      return null;
    }
    if (debugInfoLocation !== "auto" && debugInfoLocation !== "external") {
      return null;
    }
    if (typeof options.externalInfoPath === "object" && options.externalInfoPath instanceof Int8Array) {
      return options.externalInfoPath;
    }
    const location = options.externalInfoPath ?? path + ".teadbg";
    let buffer;
    if (!isNodeJs) {
      const response = await fetch(location);
      if (!response.ok) {
        return null;
      }
      buffer = await response.arrayBuffer();
    } else {
      const fs = await importNodeFs();
      buffer = (await fs.readFile(location)).buffer;
    }
    return new Int8Array(buffer);
  }
  async function loadEmscriptenModules(emscriptenModulePaths, isNodeJs) {
    const keysValues = Object.entries(emscriptenModulePaths);
    return Promise.all(keysValues.map(async ([key, { pathToJs, pathToWasm }]) => {
      const [response, close] = await openPath(pathToWasm, isNodeJs);
      const [jsLoader, wasmModule] = await Promise.all([
        import(pathToJs),
        WebAssembly.compileStreaming(response)
      ]);
      const result = {
        name: key,
        jsLoader: jsLoader.default,
        wasmModule
      };
      close();
      return result;
    }));
  }

  // src/main/js/wasm-gc-runtime/simple-wrapper.ts
  var teavmGlobal = globalThis;
  var ns = teavmGlobal["TeaVM"] || {};
  teavmGlobal["TeaVM"] = ns;
  ns["wasmGC"] = ns["wasmGC"] || { load, defaults, wrapImport, ExitError };
})();

if (typeof document !== "undefined") {
window.__eaglerEpkIndex={"version":1,"originalBytes":0,"packs":{"sounds.epk":{"size":93407589,"entries":[["assets/minecraft/sounds/ambient/cave/cave1.ogg",132,33948],["assets/minecraft/sounds/ambient/cave/cave10.ogg",34142,22725],["assets/minecraft/sounds/ambient/cave/cave11.ogg",56929,36963],["assets/minecraft/sounds/ambient/cave/cave12.ogg",93954,21193],["assets/minecraft/sounds/ambient/cave/cave13.ogg",115209,29512],["assets/minecraft/sounds/ambient/cave/cave14.ogg",144783,88989],["assets/minecraft/sounds/ambient/cave/cave15.ogg",233834,58609],["assets/minecraft/sounds/ambient/cave/cave16.ogg",292505,46306],["assets/minecraft/sounds/ambient/cave/cave17.ogg",338873,97499],["assets/minecraft/sounds/ambient/cave/cave18.ogg",436434,60882],["assets/minecraft/sounds/ambient/cave/cave19.ogg",497378,98151],["assets/minecraft/sounds/ambient/cave/cave2.ogg",595590,48741],["assets/minecraft/sounds/ambient/cave/cave3.ogg",644392,50958],["assets/minecraft/sounds/ambient/cave/cave4.ogg",695411,49499],["assets/minecraft/sounds/ambient/cave/cave5.ogg",744971,67196],["assets/minecraft/sounds/ambient/cave/cave6.ogg",812228,42176],["assets/minecraft/sounds/ambient/cave/cave7.ogg",854465,45278],["assets/minecraft/sounds/ambient/cave/cave8.ogg",899804,49295],["assets/minecraft/sounds/ambient/cave/cave9.ogg",949160,27096],["assets/minecraft/sounds/ambient/nether/basalt_deltas/active1.ogg",976335,187239],["assets/minecraft/sounds/ambient/nether/basalt_deltas/active2.ogg",1163653,183867],["assets/minecraft/sounds/ambient/nether/basalt_deltas/active3.ogg",1347599,268313],["assets/minecraft/sounds/ambient/nether/basalt_deltas/active4.ogg",1615991,292417],["assets/minecraft/sounds/ambient/nether/basalt_deltas/ambience.ogg",1908488,1804970],["assets/minecraft/sounds/ambient/nether/basalt_deltas/basaltground1.ogg",3713543,117324],["assets/minecraft/sounds/ambient/nether/basalt_deltas/basaltground2.ogg",3830952,81465],["assets/minecraft/sounds/ambient/nether/basalt_deltas/basaltground3.ogg",3912502,280083],["assets/minecraft/sounds/ambient/nether/basalt_deltas/basaltground4.ogg",4192670,280565],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click1.ogg",4473313,69565],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click2.ogg",4542956,35754],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click3.ogg",4578788,44932],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click4.ogg",4623798,75132],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click5.ogg",4699008,68781],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click6.ogg",4767867,102992],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click7.ogg",4870937,54948],["assets/minecraft/sounds/ambient/nether/basalt_deltas/click8.ogg",4925963,105130],["assets/minecraft/sounds/ambient/nether/basalt_deltas/debris1.ogg",5031172,530915],["assets/minecraft/sounds/ambient/nether/basalt_deltas/debris2.ogg",5562166,794654],["assets/minecraft/sounds/ambient/nether/basalt_deltas/debris3.ogg",6356899,887607],["assets/minecraft/sounds/ambient/nether/basalt_deltas/heavy_click1.ogg",7244590,83382],["assets/minecraft/sounds/ambient/nether/basalt_deltas/heavy_click2.ogg",7328056,50407],["assets/minecraft/sounds/ambient/nether/basalt_deltas/long_debris1.ogg",7378547,190480],["assets/minecraft/sounds/ambient/nether/basalt_deltas/long_debris2.ogg",7569111,221750],["assets/minecraft/sounds/ambient/nether/basalt_deltas/plode1.ogg",7790939,261777],["assets/minecraft/sounds/ambient/nether/basalt_deltas/plode2.ogg",8052794,78220],["assets/minecraft/sounds/ambient/nether/basalt_deltas/plode3.ogg",8131092,70420],["assets/minecraft/sounds/ambient/nether/basalt_deltas/twist1.ogg",8201590,384986],["assets/minecraft/sounds/ambient/nether/basalt_deltas/twist2.ogg",8586654,278521],["assets/minecraft/sounds/ambient/nether/basalt_deltas/twist3.ogg",8865253,340159],["assets/minecraft/sounds/ambient/nether/basalt_deltas/twist4.ogg",9205490,320393],["assets/minecraft/sounds/ambient/nether/crimson_forest/addition1.ogg",9525965,431619],["assets/minecraft/sounds/ambient/nether/crimson_forest/addition2.ogg",9957666,258864],["assets/minecraft/sounds/ambient/nether/crimson_forest/addition3.ogg",10216612,442858],["assets/minecraft/sounds/ambient/nether/crimson_forest/ambience.ogg",10659551,1614568],["assets/minecraft/sounds/ambient/nether/crimson_forest/mood1.ogg",12274197,143466],["assets/minecraft/sounds/ambient/nether/crimson_forest/mood2.ogg",12417741,142531],["assets/minecraft/sounds/ambient/nether/crimson_forest/mood3.ogg",12560350,124108],["assets/minecraft/sounds/ambient/nether/crimson_forest/mood4.ogg",12684536,97073],["assets/minecraft/sounds/ambient/nether/crimson_forest/particles1.ogg",12781692,835953],["assets/minecraft/sounds/ambient/nether/crimson_forest/particles2.ogg",13617728,657098],["assets/minecraft/sounds/ambient/nether/crimson_forest/particles3.ogg",14274909,655398],["assets/minecraft/sounds/ambient/nether/crimson_forest/shine1.ogg",14930386,261483],["assets/minecraft/sounds/ambient/nether/crimson_forest/shine2.ogg",15191948,215674],["assets/minecraft/sounds/ambient/nether/crimson_forest/shine3.ogg",15407701,243189],["assets/minecraft/sounds/ambient/nether/crimson_forest/shroom1.ogg",15650970,169695],["assets/minecraft/sounds/ambient/nether/crimson_forest/shroom2.ogg",15820745,173538],["assets/minecraft/sounds/ambient/nether/crimson_forest/shroom3.ogg",15994363,169923],["assets/minecraft/sounds/ambient/nether/crimson_forest/twang1.ogg",16164365,97680],["assets/minecraft/sounds/ambient/nether/crimson_forest/voom1.ogg",16262123,222104],["assets/minecraft/sounds/ambient/nether/crimson_forest/voom2.ogg",16484305,194532],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition1.ogg",16678918,81306],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition2.ogg",16760305,151012],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition3.ogg",16911398,339502],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition4.ogg",17250981,87887],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition5.ogg",17338949,168725],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition6.ogg",17507755,74035],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition7.ogg",17581871,65535],["assets/minecraft/sounds/ambient/nether/nether_wastes/addition8.ogg",17647487,87863],["assets/minecraft/sounds/ambient/nether/nether_wastes/ambience.ogg",17735430,1327430],["assets/minecraft/sounds/ambient/nether/nether_wastes/dark1.ogg",19062937,132938],["assets/minecraft/sounds/ambient/nether/nether_wastes/dark2.ogg",19195952,153613],["assets/minecraft/sounds/ambient/nether/nether_wastes/ground1.ogg",19349644,55954],["assets/minecraft/sounds/ambient/nether/nether_wastes/ground2.ogg",19405677,28514],["assets/minecraft/sounds/ambient/nether/nether_wastes/ground3.ogg",19434270,97279],["assets/minecraft/sounds/ambient/nether/nether_wastes/ground4.ogg",19531628,77287],["assets/minecraft/sounds/ambient/nether/nether_wastes/mood1.ogg",19608992,67758],["assets/minecraft/sounds/ambient/nether/nether_wastes/mood2.ogg",19676827,76302],["assets/minecraft/sounds/ambient/nether/nether_wastes/mood3.ogg",19753206,146747],["assets/minecraft/sounds/ambient/nether/nether_wastes/mood4.ogg",19900030,40679],["assets/minecraft/sounds/ambient/nether/nether_wastes/mood5.ogg",19940786,42964],["assets/minecraft/sounds/ambient/nether/soulsand_valley/ambience.ogg",19983832,2329845],["assets/minecraft/sounds/ambient/nether/soulsand_valley/mood1.ogg",22313756,186848],["assets/minecraft/sounds/ambient/nether/soulsand_valley/mood2.ogg",22500683,291518],["assets/minecraft/sounds/ambient/nether/soulsand_valley/mood3.ogg",22792280,114921],["assets/minecraft/sounds/ambient/nether/soulsand_valley/mood4.ogg",22907280,154024],["assets/minecraft/sounds/ambient/nether/soulsand_valley/sand1.ogg",23061383,369673],["assets/minecraft/sounds/ambient/nether/soulsand_valley/sand2.ogg",23431135,348447],["assets/minecraft/sounds/ambient/nether/soulsand_valley/sand3.ogg",23779661,357963],["assets/minecraft/sounds/ambient/nether/soulsand_valley/voices1.ogg",24137705,288148],["assets/minecraft/sounds/ambient/nether/soulsand_valley/voices2.ogg",24425934,271477],["assets/minecraft/sounds/ambient/nether/soulsand_valley/voices3.ogg",24697492,224793],["assets/minecraft/sounds/ambient/nether/soulsand_valley/voices4.ogg",24922366,183635],["assets/minecraft/sounds/ambient/nether/soulsand_valley/voices5.ogg",25106082,105687],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper1.ogg",25211851,455498],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper2.ogg",25667431,174627],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper3.ogg",25842140,383894],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper4.ogg",26226116,274925],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper5.ogg",26501123,271043],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper6.ogg",26772248,132726],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper7.ogg",26905056,225032],["assets/minecraft/sounds/ambient/nether/soulsand_valley/whisper8.ogg",27130170,260837],["assets/minecraft/sounds/ambient/nether/soulsand_valley/wind1.ogg",27391086,526166],["assets/minecraft/sounds/ambient/nether/soulsand_valley/wind2.ogg",27917331,427527],["assets/minecraft/sounds/ambient/nether/soulsand_valley/wind3.ogg",28344937,530738],["assets/minecraft/sounds/ambient/nether/soulsand_valley/wind4.ogg",28875754,341573],["assets/minecraft/sounds/ambient/nether/soulsand_valley/with1.ogg",29217406,315459],["assets/minecraft/sounds/ambient/nether/warped_forest/addition1.ogg",29532946,226642],["assets/minecraft/sounds/ambient/nether/warped_forest/addition2.ogg",29759669,290633],["assets/minecraft/sounds/ambient/nether/warped_forest/addition3.ogg",30050383,307744],["assets/minecraft/sounds/ambient/nether/warped_forest/addition4.ogg",30358208,424898],["assets/minecraft/sounds/ambient/nether/warped_forest/addition5.ogg",30783187,353979],["assets/minecraft/sounds/ambient/nether/warped_forest/addition6.ogg",31137247,233430],["assets/minecraft/sounds/ambient/nether/warped_forest/ambience.ogg",31370757,1691320],["assets/minecraft/sounds/ambient/nether/warped_forest/creak1.ogg",33062155,86498],["assets/minecraft/sounds/ambient/nether/warped_forest/creak2.ogg",33148731,66745],["assets/minecraft/sounds/ambient/nether/warped_forest/creak3.ogg",33215554,143147],["assets/minecraft/sounds/ambient/nether/warped_forest/creak4.ogg",33358779,39151],["assets/minecraft/sounds/ambient/nether/warped_forest/creak5.ogg",33398008,73856],["assets/minecraft/sounds/ambient/nether/warped_forest/enish1.ogg",33471942,247002],["assets/minecraft/sounds/ambient/nether/warped_forest/enish2.ogg",33719022,206678],["assets/minecraft/sounds/ambient/nether/warped_forest/enish3.ogg",33925778,236908],["assets/minecraft/sounds/ambient/nether/warped_forest/help1.ogg",34162763,198992],["assets/minecraft/sounds/ambient/nether/warped_forest/help2.ogg",34361832,221711],["assets/minecraft/sounds/ambient/nether/warped_forest/here1.ogg",34583620,352001],["assets/minecraft/sounds/ambient/nether/warped_forest/here2.ogg",34935698,202212],["assets/minecraft/sounds/ambient/nether/warped_forest/here3.ogg",35137987,177983],["assets/minecraft/sounds/ambient/nether/warped_forest/mood1.ogg",35316047,120478],["assets/minecraft/sounds/ambient/nether/warped_forest/mood2.ogg",35436602,107989],["assets/minecraft/sounds/ambient/nether/warped_forest/mood3.ogg",35544668,25920],["assets/minecraft/sounds/ambient/nether/warped_forest/mood4.ogg",35570665,87915],["assets/minecraft/sounds/ambient/nether/warped_forest/mood5.ogg",35658657,80486],["assets/minecraft/sounds/ambient/nether/warped_forest/mood6.ogg",35739220,87357],["assets/minecraft/sounds/ambient/nether/warped_forest/mood7.ogg",35826654,65001],["assets/minecraft/sounds/ambient/nether/warped_forest/mood8.ogg",35891732,75882],["assets/minecraft/sounds/ambient/nether/warped_forest/mood9.ogg",35967691,94579],["assets/minecraft/sounds/ambient/underwater/additions/animal1.ogg",36062349,251909],["assets/minecraft/sounds/ambient/underwater/additions/animal2.ogg",36314337,38811],["assets/minecraft/sounds/ambient/underwater/additions/bass_whale1.ogg",36353231,69205],["assets/minecraft/sounds/ambient/underwater/additions/bass_whale2.ogg",36422519,77125],["assets/minecraft/sounds/ambient/underwater/additions/bubbles1.ogg",36499724,39554],["assets/minecraft/sounds/ambient/underwater/additions/bubbles2.ogg",36539358,20234],["assets/minecraft/sounds/ambient/underwater/additions/bubbles3.ogg",36559672,28101],["assets/minecraft/sounds/ambient/underwater/additions/bubbles4.ogg",36587853,52699],["assets/minecraft/sounds/ambient/underwater/additions/bubbles5.ogg",36640632,54404],["assets/minecraft/sounds/ambient/underwater/additions/bubbles6.ogg",36695116,62362],["assets/minecraft/sounds/ambient/underwater/additions/crackles1.ogg",36757559,43749],["assets/minecraft/sounds/ambient/underwater/additions/crackles2.ogg",36801389,38562],["assets/minecraft/sounds/ambient/underwater/additions/dark1.ogg",36840028,174643],["assets/minecraft/sounds/ambient/underwater/additions/dark2.ogg",37014748,139004],["assets/minecraft/sounds/ambient/underwater/additions/dark3.ogg",37153829,103982],["assets/minecraft/sounds/ambient/underwater/additions/dark4.ogg",37257888,75239],["assets/minecraft/sounds/ambient/underwater/additions/driplets1.ogg",37333208,41760],["assets/minecraft/sounds/ambient/underwater/additions/driplets2.ogg",37375049,60076],["assets/minecraft/sounds/ambient/underwater/additions/earth_crack.ogg",37435208,55552],["assets/minecraft/sounds/ambient/underwater/additions/water1.ogg",37490838,126423],["assets/minecraft/sounds/ambient/underwater/additions/water2.ogg",37617339,89094],["assets/minecraft/sounds/ambient/underwater/enter1.ogg",37706501,83001],["assets/minecraft/sounds/ambient/underwater/enter2.ogg",37789570,58834],["assets/minecraft/sounds/ambient/underwater/enter3.ogg",37848472,60138],["assets/minecraft/sounds/ambient/underwater/exit1.ogg",37908677,94195],["assets/minecraft/sounds/ambient/underwater/exit2.ogg",38002939,72994],["assets/minecraft/sounds/ambient/underwater/exit3.ogg",38076000,65214],["assets/minecraft/sounds/ambient/underwater/underwater_ambience.ogg",38141295,650488],["assets/minecraft/sounds/ambient/weather/rain1.ogg",38791847,22230],["assets/minecraft/sounds/ambient/weather/rain2.ogg",38814141,23292],["assets/minecraft/sounds/ambient/weather/rain3.ogg",38837497,23967],["assets/minecraft/sounds/ambient/weather/rain4.ogg",38861528,23963],["assets/minecraft/sounds/ambient/weather/rain5.ogg",38885555,22157],["assets/minecraft/sounds/ambient/weather/rain6.ogg",38907776,23159],["assets/minecraft/sounds/ambient/weather/rain7.ogg",38930999,23713],["assets/minecraft/sounds/ambient/weather/rain8.ogg",38954776,24855],["assets/minecraft/sounds/ambient/weather/thunder1.ogg",38979698,24468],["assets/minecraft/sounds/ambient/weather/thunder2.ogg",39004233,25571],["assets/minecraft/sounds/ambient/weather/thunder3.ogg",39029871,27653],["assets/minecraft/sounds/block/amethyst/break1.ogg",39057588,33986],["assets/minecraft/sounds/block/amethyst/break2.ogg",39091638,32654],["assets/minecraft/sounds/block/amethyst/break3.ogg",39124356,30085],["assets/minecraft/sounds/block/amethyst/break4.ogg",39154505,32813],["assets/minecraft/sounds/block/amethyst/place1.ogg",39187382,18349],["assets/minecraft/sounds/block/amethyst/place2.ogg",39205795,17765],["assets/minecraft/sounds/block/amethyst/place3.ogg",39223624,17897],["assets/minecraft/sounds/block/amethyst/place4.ogg",39241585,17333],["assets/minecraft/sounds/block/amethyst/shimmer.ogg",39258983,77363],["assets/minecraft/sounds/block/amethyst/step1.ogg",39336409,41955],["assets/minecraft/sounds/block/amethyst/step10.ogg",39378428,37378],["assets/minecraft/sounds/block/amethyst/step11.ogg",39415870,32734],["assets/minecraft/sounds/block/amethyst/step12.ogg",39448668,38202],["assets/minecraft/sounds/block/amethyst/step13.ogg",39486934,35935],["assets/minecraft/sounds/block/amethyst/step14.ogg",39522933,37245],["assets/minecraft/sounds/block/amethyst/step2.ogg",39560241,38514],["assets/minecraft/sounds/block/amethyst/step3.ogg",39598818,47494],["assets/minecraft/sounds/block/amethyst/step4.ogg",39646375,40595],["assets/minecraft/sounds/block/amethyst/step5.ogg",39687033,35518],["assets/minecraft/sounds/block/amethyst/step6.ogg",39722614,40373],["assets/minecraft/sounds/block/amethyst/step7.ogg",39763050,37547],["assets/minecraft/sounds/block/amethyst/step8.ogg",39800660,35904],["assets/minecraft/sounds/block/amethyst/step9.ogg",39836627,43317],["assets/minecraft/sounds/block/amethyst_cluster/break1.ogg",39880016,39104],["assets/minecraft/sounds/block/amethyst_cluster/break2.ogg",39919192,36236],["assets/minecraft/sounds/block/amethyst_cluster/break3.ogg",39955500,34600],["assets/minecraft/sounds/block/amethyst_cluster/break4.ogg",39990172,37598],["assets/minecraft/sounds/block/amethyst_cluster/place1.ogg",40027842,33665],["assets/minecraft/sounds/block/amethyst_cluster/place2.ogg",40061579,28277],["assets/minecraft/sounds/block/amethyst_cluster/place3.ogg",40089928,35912],["assets/minecraft/sounds/block/amethyst_cluster/place4.ogg",40125912,31961],["assets/minecraft/sounds/block/ancient_debris/break1.ogg",40157943,20040],["assets/minecraft/sounds/block/ancient_debris/break2.ogg",40178053,19347],["assets/minecraft/sounds/block/ancient_debris/break3.ogg",40197470,19028],["assets/minecraft/sounds/block/ancient_debris/break4.ogg",40216568,18054],["assets/minecraft/sounds/block/ancient_debris/break5.ogg",40234692,21026],["assets/minecraft/sounds/block/azalea/break1.ogg",40255780,21118],["assets/minecraft/sounds/block/azalea/break2.ogg",40276960,20626],["assets/minecraft/sounds/block/azalea/break3.ogg",40297648,21697],["assets/minecraft/sounds/block/azalea/break4.ogg",40319407,24289],["assets/minecraft/sounds/block/azalea/break5.ogg",40343758,23522],["assets/minecraft/sounds/block/azalea/break6.ogg",40367342,23577],["assets/minecraft/sounds/block/azalea/step1.ogg",40390980,17534],["assets/minecraft/sounds/block/azalea/step2.ogg",40408575,19537],["assets/minecraft/sounds/block/azalea/step3.ogg",40428173,16726],["assets/minecraft/sounds/block/azalea/step4.ogg",40444960,19003],["assets/minecraft/sounds/block/azalea/step5.ogg",40464024,19034],["assets/minecraft/sounds/block/azalea/step6.ogg",40483119,19746],["assets/minecraft/sounds/block/azalea_leaves/break1.ogg",40502934,15743],["assets/minecraft/sounds/block/azalea_leaves/break2.ogg",40518746,17529],["assets/minecraft/sounds/block/azalea_leaves/break3.ogg",40536344,18850],["assets/minecraft/sounds/block/azalea_leaves/break4.ogg",40555263,14501],["assets/minecraft/sounds/block/azalea_leaves/break5.ogg",40569833,14357],["assets/minecraft/sounds/block/azalea_leaves/break6.ogg",40584259,16283],["assets/minecraft/sounds/block/azalea_leaves/break7.ogg",40600611,17025],["assets/minecraft/sounds/block/azalea_leaves/step1.ogg",40617704,16823],["assets/minecraft/sounds/block/azalea_leaves/step2.ogg",40634595,28107],["assets/minecraft/sounds/block/azalea_leaves/step3.ogg",40662770,19060],["assets/minecraft/sounds/block/azalea_leaves/step4.ogg",40681898,22467],["assets/minecraft/sounds/block/azalea_leaves/step5.ogg",40704433,18838],["assets/minecraft/sounds/block/bamboo/place1.ogg",40723333,11581],["assets/minecraft/sounds/block/bamboo/place2.ogg",40734976,12576],["assets/minecraft/sounds/block/bamboo/place3.ogg",40747614,11598],["assets/minecraft/sounds/block/bamboo/place4.ogg",40759274,11527],["assets/minecraft/sounds/block/bamboo/place5.ogg",40770863,12313],["assets/minecraft/sounds/block/bamboo/place6.ogg",40783238,11838],["assets/minecraft/sounds/block/bamboo/sapling_hit1.ogg",40795144,9815],["assets/minecraft/sounds/block/bamboo/sapling_hit2.ogg",40805027,12582],["assets/minecraft/sounds/block/bamboo/sapling_hit3.ogg",40817677,9681],["assets/minecraft/sounds/block/bamboo/sapling_hit4.ogg",40827426,10833],["assets/minecraft/sounds/block/bamboo/sapling_hit5.ogg",40838327,12646],["assets/minecraft/sounds/block/bamboo/sapling_place1.ogg",40851043,13570],["assets/minecraft/sounds/block/bamboo/sapling_place2.ogg",40864683,13978],["assets/minecraft/sounds/block/bamboo/sapling_place3.ogg",40878731,13630],["assets/minecraft/sounds/block/bamboo/sapling_place4.ogg",40892431,13307],["assets/minecraft/sounds/block/bamboo/sapling_place5.ogg",40905808,14242],["assets/minecraft/sounds/block/bamboo/sapling_place6.ogg",40920120,13918],["assets/minecraft/sounds/block/bamboo/step1.ogg",40934099,11181],["assets/minecraft/sounds/block/bamboo/step2.ogg",40945341,10858],["assets/minecraft/sounds/block/bamboo/step3.ogg",40956260,10569],["assets/minecraft/sounds/block/bamboo/step4.ogg",40966890,10648],["assets/minecraft/sounds/block/bamboo/step5.ogg",40977599,10495],["assets/minecraft/sounds/block/bamboo/step6.ogg",40988155,9941],["assets/minecraft/sounds/block/barrel/close.ogg",40998157,16195],["assets/minecraft/sounds/block/barrel/open1.ogg",41014413,16567],["assets/minecraft/sounds/block/barrel/open2.ogg",41031041,18841],["assets/minecraft/sounds/block/basalt/break1.ogg",41049944,20623],["assets/minecraft/sounds/block/basalt/break2.ogg",41070629,20969],["assets/minecraft/sounds/block/basalt/break3.ogg",41091660,20065],["assets/minecraft/sounds/block/basalt/break4.ogg",41111787,19142],["assets/minecraft/sounds/block/basalt/break5.ogg",41130991,21194],["assets/minecraft/sounds/block/basalt/step1.ogg",41152246,21259],["assets/minecraft/sounds/block/basalt/step2.ogg",41173566,19691],["assets/minecraft/sounds/block/basalt/step3.ogg",41193318,18961],["assets/minecraft/sounds/block/basalt/step4.ogg",41212340,20207],["assets/minecraft/sounds/block/basalt/step5.ogg",41232608,19615],["assets/minecraft/sounds/block/basalt/step6.ogg",41252284,20779],["assets/minecraft/sounds/block/beacon/activate.ogg",41273127,39927],["assets/minecraft/sounds/block/beacon/ambient.ogg",41313117,132987],["assets/minecraft/sounds/block/beacon/deactivate.ogg",41446170,38333],["assets/minecraft/sounds/block/beacon/power1.ogg",41484565,58640],["assets/minecraft/sounds/block/beacon/power2.ogg",41543267,54437],["assets/minecraft/sounds/block/beacon/power3.ogg",41597766,52954],["assets/minecraft/sounds/block/beehive/drip1.ogg",41650782,11443],["assets/minecraft/sounds/block/beehive/drip2.ogg",41662287,9032],["assets/minecraft/sounds/block/beehive/drip3.ogg",41671381,9054],["assets/minecraft/sounds/block/beehive/drip4.ogg",41680497,17621],["assets/minecraft/sounds/block/beehive/drip5.ogg",41698180,23407],["assets/minecraft/sounds/block/beehive/drip6.ogg",41721649,20892],["assets/minecraft/sounds/block/beehive/enter.ogg",41742603,36678],["assets/minecraft/sounds/block/beehive/exit.ogg",41779342,15819],["assets/minecraft/sounds/block/beehive/shear.ogg",41795223,16396],["assets/minecraft/sounds/block/beehive/work1.ogg",41811681,31142],["assets/minecraft/sounds/block/beehive/work2.ogg",41842885,43644],["assets/minecraft/sounds/block/beehive/work3.ogg",41886591,38436],["assets/minecraft/sounds/block/beehive/work4.ogg",41925089,46364],["assets/minecraft/sounds/block/bell/bell_use01.ogg",41971517,10846],["assets/minecraft/sounds/block/bell/bell_use02.ogg",41982427,10714],["assets/minecraft/sounds/block/bell/resonate.ogg",41993203,25307],["assets/minecraft/sounds/block/big_dripleaf/break1.ogg",42018578,13224],["assets/minecraft/sounds/block/big_dripleaf/break2.ogg",42031870,20365],["assets/minecraft/sounds/block/big_dripleaf/break3.ogg",42052303,15904],["assets/minecraft/sounds/block/big_dripleaf/break4.ogg",42068275,17161],["assets/minecraft/sounds/block/big_dripleaf/break5.ogg",42085504,17226],["assets/minecraft/sounds/block/big_dripleaf/break6.ogg",42102798,13534],["assets/minecraft/sounds/block/big_dripleaf/step1.ogg",42116399,17001],["assets/minecraft/sounds/block/big_dripleaf/step2.ogg",42133467,16658],["assets/minecraft/sounds/block/big_dripleaf/step3.ogg",42150192,16030],["assets/minecraft/sounds/block/big_dripleaf/step4.ogg",42166289,14157],["assets/minecraft/sounds/block/big_dripleaf/step5.ogg",42180513,15002],["assets/minecraft/sounds/block/big_dripleaf/step6.ogg",42195582,18706],["assets/minecraft/sounds/block/big_dripleaf/tilt_down1.ogg",42214360,15540],["assets/minecraft/sounds/block/big_dripleaf/tilt_down2.ogg",42229972,16600],["assets/minecraft/sounds/block/big_dripleaf/tilt_down3.ogg",42246644,16975],["assets/minecraft/sounds/block/big_dripleaf/tilt_down4.ogg",42263691,17308],["assets/minecraft/sounds/block/big_dripleaf/tilt_down5.ogg",42281071,15734],["assets/minecraft/sounds/block/big_dripleaf/tilt_up1.ogg",42296875,30278],["assets/minecraft/sounds/block/big_dripleaf/tilt_up2.ogg",42327223,24637],["assets/minecraft/sounds/block/big_dripleaf/tilt_up3.ogg",42351930,23371],["assets/minecraft/sounds/block/big_dripleaf/tilt_up4.ogg",42375371,24540],["assets/minecraft/sounds/block/blastfurnace/blastfurnace1.ogg",42399986,95345],["assets/minecraft/sounds/block/blastfurnace/blastfurnace2.ogg",42495406,97682],["assets/minecraft/sounds/block/blastfurnace/blastfurnace3.ogg",42593163,106757],["assets/minecraft/sounds/block/blastfurnace/blastfurnace4.ogg",42699995,100787],["assets/minecraft/sounds/block/blastfurnace/blastfurnace5.ogg",42800857,110028],["assets/minecraft/sounds/block/bone_block/break1.ogg",42910951,13544],["assets/minecraft/sounds/block/bone_block/break2.ogg",42924561,12134],["assets/minecraft/sounds/block/bone_block/break3.ogg",42936761,14416],["assets/minecraft/sounds/block/bone_block/break4.ogg",42951243,14079],["assets/minecraft/sounds/block/bone_block/break5.ogg",42965388,14895],["assets/minecraft/sounds/block/bone_block/step1.ogg",42980348,19575],["assets/minecraft/sounds/block/bone_block/step2.ogg",42999988,16034],["assets/minecraft/sounds/block/bone_block/step3.ogg",43016087,15355],["assets/minecraft/sounds/block/bone_block/step4.ogg",43031507,17449],["assets/minecraft/sounds/block/bone_block/step5.ogg",43049021,17663],["assets/minecraft/sounds/block/brewing_stand/brew1.ogg",43066752,11092],["assets/minecraft/sounds/block/brewing_stand/brew2.ogg",43077912,12877],["assets/minecraft/sounds/block/bubble_column/bubble1.ogg",43090859,14211],["assets/minecraft/sounds/block/bubble_column/bubble2.ogg",43105140,10322],["assets/minecraft/sounds/block/bubble_column/bubble3.ogg",43115532,12425],["assets/minecraft/sounds/block/bubble_column/upwards_ambient1.ogg",43128036,29145],["assets/minecraft/sounds/block/bubble_column/upwards_ambient2.ogg",43157260,56352],["assets/minecraft/sounds/block/bubble_column/upwards_ambient3.ogg",43213691,44722],["assets/minecraft/sounds/block/bubble_column/upwards_ambient4.ogg",43258492,39360],["assets/minecraft/sounds/block/bubble_column/upwards_ambient5.ogg",43297931,83114],["assets/minecraft/sounds/block/bubble_column/upwards_inside.ogg",43381122,98104],["assets/minecraft/sounds/block/bubble_column/whirlpool_ambient1.ogg",43479307,83869],["assets/minecraft/sounds/block/bubble_column/whirlpool_ambient2.ogg",43563257,70276],["assets/minecraft/sounds/block/bubble_column/whirlpool_ambient3.ogg",43633614,63797],["assets/minecraft/sounds/block/bubble_column/whirlpool_ambient4.ogg",43697492,59997],["assets/minecraft/sounds/block/bubble_column/whirlpool_ambient5.ogg",43757570,45366],["assets/minecraft/sounds/block/bubble_column/whirlpool_inside.ogg",43803015,54261],["assets/minecraft/sounds/block/cake/add_candle1.ogg",43857341,18273],["assets/minecraft/sounds/block/cake/add_candle2.ogg",43875679,14865],["assets/minecraft/sounds/block/cake/add_candle3.ogg",43890609,15802],["assets/minecraft/sounds/block/calcite/break1.ogg",43906474,16944],["assets/minecraft/sounds/block/calcite/break2.ogg",43923481,19350],["assets/minecraft/sounds/block/calcite/break3.ogg",43942894,16222],["assets/minecraft/sounds/block/calcite/break4.ogg",43959179,16679],["assets/minecraft/sounds/block/calcite/place1.ogg",43975921,13086],["assets/minecraft/sounds/block/calcite/place2.ogg",43989070,13128],["assets/minecraft/sounds/block/calcite/place3.ogg",44002261,13025],["assets/minecraft/sounds/block/calcite/place4.ogg",44015349,12080],["assets/minecraft/sounds/block/calcite/step1.ogg",44027491,18555],["assets/minecraft/sounds/block/calcite/step2.ogg",44046108,14907],["assets/minecraft/sounds/block/calcite/step3.ogg",44061077,13623],["assets/minecraft/sounds/block/calcite/step4.ogg",44074762,16187],["assets/minecraft/sounds/block/calcite/step5.ogg",44091011,16194],["assets/minecraft/sounds/block/calcite/step6.ogg",44107267,18037],["assets/minecraft/sounds/block/campfire/crackle1.ogg",44125370,19377],["assets/minecraft/sounds/block/campfire/crackle2.ogg",44144813,17334],["assets/minecraft/sounds/block/campfire/crackle3.ogg",44162213,19745],["assets/minecraft/sounds/block/campfire/crackle4.ogg",44182024,12572],["assets/minecraft/sounds/block/campfire/crackle5.ogg",44194662,14104],["assets/minecraft/sounds/block/campfire/crackle6.ogg",44208832,13172],["assets/minecraft/sounds/block/candle/ambient1.ogg",44222068,14305],["assets/minecraft/sounds/block/candle/ambient2.ogg",44236437,13437],["assets/minecraft/sounds/block/candle/ambient3.ogg",44249938,11751],["assets/minecraft/sounds/block/candle/ambient4.ogg",44261753,15630],["assets/minecraft/sounds/block/candle/ambient5.ogg",44277447,17337],["assets/minecraft/sounds/block/candle/ambient6.ogg",44294848,14068],["assets/minecraft/sounds/block/candle/ambient7.ogg",44308980,15225],["assets/minecraft/sounds/block/candle/ambient8.ogg",44324269,21786],["assets/minecraft/sounds/block/candle/ambient9.ogg",44346119,24788],["assets/minecraft/sounds/block/candle/break1.ogg",44370969,13742],["assets/minecraft/sounds/block/candle/break2.ogg",44384773,12351],["assets/minecraft/sounds/block/candle/break3.ogg",44397186,14453],["assets/minecraft/sounds/block/candle/break4.ogg",44411701,14359],["assets/minecraft/sounds/block/candle/break5.ogg",44426122,12957],["assets/minecraft/sounds/block/candle/extinguish1.ogg",44439146,25370],["assets/minecraft/sounds/block/candle/extinguish2.ogg",44464583,25959],["assets/minecraft/sounds/block/candle/extinguish3.ogg",44490609,23688],["assets/minecraft/sounds/block/candle/step1.ogg",44514358,16770],["assets/minecraft/sounds/block/candle/step2.ogg",44531189,14012],["assets/minecraft/sounds/block/candle/step3.ogg",44545262,14906],["assets/minecraft/sounds/block/candle/step4.ogg",44560229,16741],["assets/minecraft/sounds/block/candle/step5.ogg",44577031,16197],["assets/minecraft/sounds/block/cauldron/dye1.ogg",44593290,39603],["assets/minecraft/sounds/block/cauldron/dye2.ogg",44632955,38651],["assets/minecraft/sounds/block/cauldron/dye3.ogg",44671668,36693],["assets/minecraft/sounds/block/cave_vines/break1.ogg",44708427,15075],["assets/minecraft/sounds/block/cave_vines/break2.ogg",44723568,12936],["assets/minecraft/sounds/block/cave_vines/break3.ogg",44736570,14014],["assets/minecraft/sounds/block/cave_vines/break4.ogg",44750650,15868],["assets/minecraft/sounds/block/cave_vines/break5.ogg",44766584,15301],["assets/minecraft/sounds/block/chain/break1.ogg",44781946,14319],["assets/minecraft/sounds/block/chain/break2.ogg",44796326,15231],["assets/minecraft/sounds/block/chain/break3.ogg",44811618,15608],["assets/minecraft/sounds/block/chain/break4.ogg",44827287,16624],["assets/minecraft/sounds/block/chain/step1.ogg",44843971,19864],["assets/minecraft/sounds/block/chain/step2.ogg",44863895,15829],["assets/minecraft/sounds/block/chain/step3.ogg",44879784,16081],["assets/minecraft/sounds/block/chain/step4.ogg",44895925,17495],["assets/minecraft/sounds/block/chain/step5.ogg",44913480,17973],["assets/minecraft/sounds/block/chain/step6.ogg",44931513,19167],["assets/minecraft/sounds/block/chest/close.ogg",44950740,17135],["assets/minecraft/sounds/block/chest/close2.ogg",44967936,18271],["assets/minecraft/sounds/block/chest/close3.ogg",44986268,16175],["assets/minecraft/sounds/block/chest/open.ogg",45002502,8916],["assets/minecraft/sounds/block/chorus_flower/death1.ogg",45011487,16467],["assets/minecraft/sounds/block/chorus_flower/death2.ogg",45028023,16267],["assets/minecraft/sounds/block/chorus_flower/death3.ogg",45044359,10243],["assets/minecraft/sounds/block/chorus_flower/grow1.ogg",45054670,13938],["assets/minecraft/sounds/block/chorus_flower/grow2.ogg",45068676,15249],["assets/minecraft/sounds/block/chorus_flower/grow3.ogg",45083993,17264],["assets/minecraft/sounds/block/chorus_flower/grow4.ogg",45101325,14078],["assets/minecraft/sounds/block/composter/empty1.ogg",45115468,10769],["assets/minecraft/sounds/block/composter/empty2.ogg",45126302,11363],["assets/minecraft/sounds/block/composter/empty3.ogg",45137730,12765],["assets/minecraft/sounds/block/composter/fill1.ogg",45150559,13273],["assets/minecraft/sounds/block/composter/fill2.ogg",45163896,12183],["assets/minecraft/sounds/block/composter/fill3.ogg",45176143,13309],["assets/minecraft/sounds/block/composter/fill4.ogg",45189516,13048],["assets/minecraft/sounds/block/composter/fill_success1.ogg",45202636,15565],["assets/minecraft/sounds/block/composter/fill_success2.ogg",45218273,15926],["assets/minecraft/sounds/block/composter/fill_success3.ogg",45234271,15575],["assets/minecraft/sounds/block/composter/fill_success4.ogg",45249918,16567],["assets/minecraft/sounds/block/composter/ready1.ogg",45266550,30746],["assets/minecraft/sounds/block/composter/ready2.ogg",45297361,23758],["assets/minecraft/sounds/block/composter/ready3.ogg",45321184,24490],["assets/minecraft/sounds/block/composter/ready4.ogg",45345739,28959],["assets/minecraft/sounds/block/conduit/activate.ogg",45374763,46044],["assets/minecraft/sounds/block/conduit/ambient.ogg",45420871,69364],["assets/minecraft/sounds/block/conduit/attack1.ogg",45490299,67064],["assets/minecraft/sounds/block/conduit/attack2.ogg",45557427,57087],["assets/minecraft/sounds/block/conduit/attack3.ogg",45614578,66937],["assets/minecraft/sounds/block/conduit/deactivate.ogg",45681582,64125],["assets/minecraft/sounds/block/conduit/short1.ogg",45745770,46578],["assets/minecraft/sounds/block/conduit/short2.ogg",45792411,28256],["assets/minecraft/sounds/block/conduit/short3.ogg",45820730,43557],["assets/minecraft/sounds/block/conduit/short4.ogg",45864350,46003],["assets/minecraft/sounds/block/conduit/short5.ogg",45910416,36036],["assets/minecraft/sounds/block/conduit/short6.ogg",45946515,45372],["assets/minecraft/sounds/block/conduit/short7.ogg",45991950,43555],["assets/minecraft/sounds/block/conduit/short8.ogg",46035568,47892],["assets/minecraft/sounds/block/conduit/short9.ogg",46083523,43928],["assets/minecraft/sounds/block/copper/break1.ogg",46127513,16619],["assets/minecraft/sounds/block/copper/break2.ogg",46144194,18178],["assets/minecraft/sounds/block/copper/break3.ogg",46162434,16182],["assets/minecraft/sounds/block/copper/break4.ogg",46178678,16050],["assets/minecraft/sounds/block/copper/step1.ogg",46194789,19984],["assets/minecraft/sounds/block/copper/step2.ogg",46214834,18880],["assets/minecraft/sounds/block/copper/step3.ogg",46233775,17531],["assets/minecraft/sounds/block/copper/step4.ogg",46251367,17982],["assets/minecraft/sounds/block/copper/step5.ogg",46269410,19832],["assets/minecraft/sounds/block/copper/step6.ogg",46289303,19436],["assets/minecraft/sounds/block/deepslate/break1.ogg",46308804,22841],["assets/minecraft/sounds/block/deepslate/break2.ogg",46331710,23911],["assets/minecraft/sounds/block/deepslate/break3.ogg",46355686,31248],["assets/minecraft/sounds/block/deepslate/break4.ogg",46386999,29116],["assets/minecraft/sounds/block/deepslate/place1.ogg",46416180,20756],["assets/minecraft/sounds/block/deepslate/place2.ogg",46437001,17751],["assets/minecraft/sounds/block/deepslate/place3.ogg",46454817,19211],["assets/minecraft/sounds/block/deepslate/place4.ogg",46474093,16891],["assets/minecraft/sounds/block/deepslate/place5.ogg",46491049,19930],["assets/minecraft/sounds/block/deepslate/place6.ogg",46511044,17561],["assets/minecraft/sounds/block/deepslate/step1.ogg",46528669,23972],["assets/minecraft/sounds/block/deepslate/step2.ogg",46552705,20535],["assets/minecraft/sounds/block/deepslate/step3.ogg",46573304,23885],["assets/minecraft/sounds/block/deepslate/step4.ogg",46597253,20931],["assets/minecraft/sounds/block/deepslate/step5.ogg",46618248,22244],["assets/minecraft/sounds/block/deepslate/step6.ogg",46640556,23942],["assets/minecraft/sounds/block/deepslate_bricks/place1.ogg",46664570,22725],["assets/minecraft/sounds/block/deepslate_bricks/place2.ogg",46687367,18869],["assets/minecraft/sounds/block/deepslate_bricks/place3.ogg",46706308,19304],["assets/minecraft/sounds/block/deepslate_bricks/place4.ogg",46725684,19768],["assets/minecraft/sounds/block/deepslate_bricks/place5.ogg",46745524,19992],["assets/minecraft/sounds/block/deepslate_bricks/place6.ogg",46765588,18717],["assets/minecraft/sounds/block/deepslate_bricks/step1.ogg",46784376,21764],["assets/minecraft/sounds/block/deepslate_bricks/step2.ogg",46806211,17754],["assets/minecraft/sounds/block/deepslate_bricks/step3.ogg",46824036,20691],["assets/minecraft/sounds/block/deepslate_bricks/step4.ogg",46844798,21047],["assets/minecraft/sounds/block/deepslate_bricks/step5.ogg",46865916,18178],["assets/minecraft/sounds/block/dripstone/break1.ogg",46884159,16912],["assets/minecraft/sounds/block/dripstone/break2.ogg",46901136,16579],["assets/minecraft/sounds/block/dripstone/break3.ogg",46917780,15895],["assets/minecraft/sounds/block/dripstone/break4.ogg",46933740,15470],["assets/minecraft/sounds/block/dripstone/break5.ogg",46949275,17030],["assets/minecraft/sounds/block/dripstone/step1.ogg",46966369,18375],["assets/minecraft/sounds/block/dripstone/step2.ogg",46984808,16957],["assets/minecraft/sounds/block/dripstone/step3.ogg",47001829,15139],["assets/minecraft/sounds/block/dripstone/step4.ogg",47017032,17093],["assets/minecraft/sounds/block/dripstone/step5.ogg",47034189,16392],["assets/minecraft/sounds/block/dripstone/step6.ogg",47050645,16679],["assets/minecraft/sounds/block/enchantment_table/enchant1.ogg",47067399,14984],["assets/minecraft/sounds/block/enchantment_table/enchant2.ogg",47082458,14972],["assets/minecraft/sounds/block/enchantment_table/enchant3.ogg",47097505,16575],["assets/minecraft/sounds/block/end_portal/endportal.ogg",47114149,69852],["assets/minecraft/sounds/block/end_portal/eyeplace1.ogg",47184070,12211],["assets/minecraft/sounds/block/end_portal/eyeplace2.ogg",47196350,13533],["assets/minecraft/sounds/block/end_portal/eyeplace3.ogg",47209952,14092],["assets/minecraft/sounds/block/enderchest/close.ogg",47224109,7840],["assets/minecraft/sounds/block/enderchest/open.ogg",47232013,14277],["assets/minecraft/sounds/block/fence_gate/close1.ogg",47246356,6492],["assets/minecraft/sounds/block/fence_gate/close2.ogg",47252914,6649],["assets/minecraft/sounds/block/fence_gate/open1.ogg",47259628,6676],["assets/minecraft/sounds/block/fence_gate/open2.ogg",47266369,7018],["assets/minecraft/sounds/block/fletching_table/fletching_table1.ogg",47273468,31344],["assets/minecraft/sounds/block/fletching_table/fletching_table2.ogg",47304893,25627],["assets/minecraft/sounds/block/fungus/break1.ogg",47330582,22426],["assets/minecraft/sounds/block/fungus/break2.ogg",47353070,20427],["assets/minecraft/sounds/block/fungus/break3.ogg",47373559,21592],["assets/minecraft/sounds/block/fungus/break4.ogg",47395213,19159],["assets/minecraft/sounds/block/fungus/break5.ogg",47414434,20402],["assets/minecraft/sounds/block/fungus/break6.ogg",47434898,21938],["assets/minecraft/sounds/block/furnace/fire_crackle1.ogg",47456906,24373],["assets/minecraft/sounds/block/furnace/fire_crackle2.ogg",47481349,22697],["assets/minecraft/sounds/block/furnace/fire_crackle3.ogg",47504116,20394],["assets/minecraft/sounds/block/furnace/fire_crackle4.ogg",47524580,20583],["assets/minecraft/sounds/block/furnace/fire_crackle5.ogg",47545233,23872],["assets/minecraft/sounds/block/grindstone/grindstone1.ogg",47569176,19389],["assets/minecraft/sounds/block/grindstone/grindstone2.ogg",47588636,26991],["assets/minecraft/sounds/block/grindstone/grindstone3.ogg",47615698,29584],["assets/minecraft/sounds/block/hanging_roots/break1.ogg",47645351,17604],["assets/minecraft/sounds/block/hanging_roots/break2.ogg",47663024,20101],["assets/minecraft/sounds/block/hanging_roots/break3.ogg",47683194,18781],["assets/minecraft/sounds/block/hanging_roots/break4.ogg",47702044,16069],["assets/minecraft/sounds/block/hanging_roots/step1.ogg",47718181,19502],["assets/minecraft/sounds/block/hanging_roots/step2.ogg",47737751,23579],["assets/minecraft/sounds/block/hanging_roots/step3.ogg",47761398,17872],["assets/minecraft/sounds/block/hanging_roots/step4.ogg",47779338,25747],["assets/minecraft/sounds/block/hanging_roots/step5.ogg",47805153,23159],["assets/minecraft/sounds/block/hanging_roots/step6.ogg",47828380,21071],["assets/minecraft/sounds/block/honeyblock/break1.ogg",47849517,21143],["assets/minecraft/sounds/block/honeyblock/break2.ogg",47870726,21949],["assets/minecraft/sounds/block/honeyblock/break3.ogg",47892741,16606],["assets/minecraft/sounds/block/honeyblock/break4.ogg",47909413,21495],["assets/minecraft/sounds/block/honeyblock/break5.ogg",47930974,18584],["assets/minecraft/sounds/block/honeyblock/slide1.ogg",47949624,27182],["assets/minecraft/sounds/block/honeyblock/slide2.ogg",47976872,28425],["assets/minecraft/sounds/block/honeyblock/slide3.ogg",48005363,29290],["assets/minecraft/sounds/block/honeyblock/slide4.ogg",48034719,23133],["assets/minecraft/sounds/block/honeyblock/step1.ogg",48057917,35807],["assets/minecraft/sounds/block/honeyblock/step2.ogg",48093789,36764],["assets/minecraft/sounds/block/honeyblock/step3.ogg",48130618,20095],["assets/minecraft/sounds/block/honeyblock/step4.ogg",48150778,34372],["assets/minecraft/sounds/block/honeyblock/step5.ogg",48185215,23683],["assets/minecraft/sounds/block/iron_door/close1.ogg",48208963,6550],["assets/minecraft/sounds/block/iron_door/close2.ogg",48215578,6590],["assets/minecraft/sounds/block/iron_door/close3.ogg",48222233,6465],["assets/minecraft/sounds/block/iron_door/close4.ogg",48228763,6579],["assets/minecraft/sounds/block/iron_door/open1.ogg",48235406,7486],["assets/minecraft/sounds/block/iron_door/open2.ogg",48242956,7612],["assets/minecraft/sounds/block/iron_door/open3.ogg",48250632,6812],["assets/minecraft/sounds/block/iron_door/open4.ogg",48257508,7306],["assets/minecraft/sounds/block/iron_trapdoor/close1.ogg",48264883,5520],["assets/minecraft/sounds/block/iron_trapdoor/close2.ogg",48270472,5278],["assets/minecraft/sounds/block/iron_trapdoor/close3.ogg",48275819,5220],["assets/minecraft/sounds/block/iron_trapdoor/close4.ogg",48281108,5580],["assets/minecraft/sounds/block/iron_trapdoor/open1.ogg",48286756,5256],["assets/minecraft/sounds/block/iron_trapdoor/open2.ogg",48292080,5566],["assets/minecraft/sounds/block/iron_trapdoor/open3.ogg",48297714,4991],["assets/minecraft/sounds/block/iron_trapdoor/open4.ogg",48302773,5516],["assets/minecraft/sounds/block/lantern/break1.ogg",48308352,10597],["assets/minecraft/sounds/block/lantern/break2.ogg",48319012,11446],["assets/minecraft/sounds/block/lantern/break3.ogg",48330521,10693],["assets/minecraft/sounds/block/lantern/break4.ogg",48341277,11154],["assets/minecraft/sounds/block/lantern/break5.ogg",48352494,10804],["assets/minecraft/sounds/block/lantern/break6.ogg",48363361,11133],["assets/minecraft/sounds/block/lantern/place1.ogg",48374557,12708],["assets/minecraft/sounds/block/lantern/place2.ogg",48387328,12087],["assets/minecraft/sounds/block/lantern/place3.ogg",48399478,12346],["assets/minecraft/sounds/block/lantern/place4.ogg",48411887,11518],["assets/minecraft/sounds/block/lantern/place5.ogg",48423468,14939],["assets/minecraft/sounds/block/lantern/place6.ogg",48438470,11752],["assets/minecraft/sounds/block/lodestone/lock1.ogg",48450286,49387],["assets/minecraft/sounds/block/lodestone/lock2.ogg",48499737,44998],["assets/minecraft/sounds/block/lodestone/place1.ogg",48544800,27259],["assets/minecraft/sounds/block/lodestone/place2.ogg",48572124,20414],["assets/minecraft/sounds/block/lodestone/place3.ogg",48592603,20538],["assets/minecraft/sounds/block/lodestone/place4.ogg",48613206,31369],["assets/minecraft/sounds/block/moss/break1.ogg",48644635,15627],["assets/minecraft/sounds/block/moss/break2.ogg",48660322,18162],["assets/minecraft/sounds/block/moss/break3.ogg",48678544,21344],["assets/minecraft/sounds/block/moss/break4.ogg",48699948,15400],["assets/minecraft/sounds/block/moss/break5.ogg",48715408,18701],["assets/minecraft/sounds/block/moss/step1.ogg",48734168,18080],["assets/minecraft/sounds/block/moss/step2.ogg",48752307,17741],["assets/minecraft/sounds/block/moss/step3.ogg",48770107,17188],["assets/minecraft/sounds/block/moss/step4.ogg",48787354,16423],["assets/minecraft/sounds/block/moss/step5.ogg",48803836,18415],["assets/minecraft/sounds/block/moss/step6.ogg",48822310,17977],["assets/minecraft/sounds/block/nether_bricks/break1.ogg",48840356,19381],["assets/minecraft/sounds/block/nether_bricks/break2.ogg",48859806,17083],["assets/minecraft/sounds/block/nether_bricks/break3.ogg",48876958,19755],["assets/minecraft/sounds/block/nether_bricks/break4.ogg",48896782,19481],["assets/minecraft/sounds/block/nether_bricks/break5.ogg",48916332,21093],["assets/minecraft/sounds/block/nether_bricks/break6.ogg",48937494,18385],["assets/minecraft/sounds/block/nether_bricks/step1.ogg",48955947,22375],["assets/minecraft/sounds/block/nether_bricks/step2.ogg",48978390,15766],["assets/minecraft/sounds/block/nether_bricks/step3.ogg",48994224,15943],["assets/minecraft/sounds/block/nether_bricks/step4.ogg",49010235,15356],["assets/minecraft/sounds/block/nether_bricks/step5.ogg",49025659,12146],["assets/minecraft/sounds/block/nether_bricks/step6.ogg",49037873,17398],["assets/minecraft/sounds/block/nether_ore/break1.ogg",49055337,21169],["assets/minecraft/sounds/block/nether_ore/break2.ogg",49076572,21023],["assets/minecraft/sounds/block/nether_ore/break3.ogg",49097661,19613],["assets/minecraft/sounds/block/nether_ore/break4.ogg",49117340,19833],["assets/minecraft/sounds/block/nether_ore/step1.ogg",49137238,32488],["assets/minecraft/sounds/block/nether_ore/step2.ogg",49169791,36288],["assets/minecraft/sounds/block/nether_ore/step3.ogg",49206144,26697],["assets/minecraft/sounds/block/nether_ore/step4.ogg",49232906,33769],["assets/minecraft/sounds/block/nether_ore/step5.ogg",49266740,28594],["assets/minecraft/sounds/block/nether_sprouts/break1.ogg",49295404,22516],["assets/minecraft/sounds/block/nether_sprouts/break2.ogg",49317990,24014],["assets/minecraft/sounds/block/nether_sprouts/break3.ogg",49342074,20347],["assets/minecraft/sounds/block/nether_sprouts/break4.ogg",49362491,26928],["assets/minecraft/sounds/block/nether_sprouts/step1.ogg",49389488,20013],["assets/minecraft/sounds/block/nether_sprouts/step2.ogg",49409570,22907],["assets/minecraft/sounds/block/nether_sprouts/step3.ogg",49432546,20013],["assets/minecraft/sounds/block/nether_sprouts/step4.ogg",49452628,18176],["assets/minecraft/sounds/block/nether_sprouts/step5.ogg",49470873,20166],["assets/minecraft/sounds/block/netherite/break1.ogg",49491104,16846],["assets/minecraft/sounds/block/netherite/break2.ogg",49508015,15824],["assets/minecraft/sounds/block/netherite/break3.ogg",49523904,16268],["assets/minecraft/sounds/block/netherite/break4.ogg",49540237,18919],["assets/minecraft/sounds/block/netherite/step1.ogg",49559220,20050],["assets/minecraft/sounds/block/netherite/step2.ogg",49579334,16887],["assets/minecraft/sounds/block/netherite/step3.ogg",49596285,16472],["assets/minecraft/sounds/block/netherite/step4.ogg",49612821,20150],["assets/minecraft/sounds/block/netherite/step5.ogg",49633035,17882],["assets/minecraft/sounds/block/netherite/step6.ogg",49650981,12175],["assets/minecraft/sounds/block/netherrack/break1.ogg",49663222,22382],["assets/minecraft/sounds/block/netherrack/break2.ogg",49685670,24366],["assets/minecraft/sounds/block/netherrack/break3.ogg",49710102,20573],["assets/minecraft/sounds/block/netherrack/break4.ogg",49730741,19413],["assets/minecraft/sounds/block/netherrack/break5.ogg",49750220,22095],["assets/minecraft/sounds/block/netherrack/break6.ogg",49772381,20059],["assets/minecraft/sounds/block/netherrack/step1.ogg",49792505,35624],["assets/minecraft/sounds/block/netherrack/step2.ogg",49828194,37516],["assets/minecraft/sounds/block/netherrack/step3.ogg",49865775,28585],["assets/minecraft/sounds/block/netherrack/step4.ogg",49894425,35758],["assets/minecraft/sounds/block/netherrack/step5.ogg",49930248,30275],["assets/minecraft/sounds/block/netherrack/step6.ogg",49960588,29986],["assets/minecraft/sounds/block/netherwart/break1.ogg",49990640,22489],["assets/minecraft/sounds/block/netherwart/break2.ogg",50013195,22970],["assets/minecraft/sounds/block/netherwart/break3.ogg",50036231,25237],["assets/minecraft/sounds/block/netherwart/break4.ogg",50061534,20797],["assets/minecraft/sounds/block/netherwart/break5.ogg",50082397,20021],["assets/minecraft/sounds/block/netherwart/break6.ogg",50102484,20792],["assets/minecraft/sounds/block/netherwart/step1.ogg",50123341,22727],["assets/minecraft/sounds/block/netherwart/step2.ogg",50146133,24962],["assets/minecraft/sounds/block/netherwart/step3.ogg",50171160,20231],["assets/minecraft/sounds/block/netherwart/step4.ogg",50191456,20219],["assets/minecraft/sounds/block/netherwart/step5.ogg",50211740,23136],["assets/minecraft/sounds/block/nylium/break1.ogg",50234938,20566],["assets/minecraft/sounds/block/nylium/break2.ogg",50255566,20607],["assets/minecraft/sounds/block/nylium/break3.ogg",50276235,22145],["assets/minecraft/sounds/block/nylium/break4.ogg",50298442,20308],["assets/minecraft/sounds/block/nylium/break5.ogg",50318812,18845],["assets/minecraft/sounds/block/nylium/break6.ogg",50337719,19482],["assets/minecraft/sounds/block/nylium/step1.ogg",50357262,23778],["assets/minecraft/sounds/block/nylium/step2.ogg",50381101,20096],["assets/minecraft/sounds/block/nylium/step3.ogg",50401258,22303],["assets/minecraft/sounds/block/nylium/step4.ogg",50423622,21084],["assets/minecraft/sounds/block/nylium/step5.ogg",50444767,20433],["assets/minecraft/sounds/block/nylium/step6.ogg",50465261,22188],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava1.ogg",50487526,12497],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava2.ogg",50500100,13619],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava3.ogg",50513796,17041],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava4.ogg",50530914,15123],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava5.ogg",50546114,16737],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava6.ogg",50562928,9271],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava_cauldron1.ogg",50572285,22107],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava_cauldron2.ogg",50594478,34450],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava_cauldron3.ogg",50629014,25243],["assets/minecraft/sounds/block/pointed_dripstone/drip_lava_cauldron4.ogg",50654343,22639],["assets/minecraft/sounds/block/pointed_dripstone/drip_water1.ogg",50677060,16025],["assets/minecraft/sounds/block/pointed_dripstone/drip_water10.ogg",50693164,9572],["assets/minecraft/sounds/block/pointed_dripstone/drip_water11.ogg",50702815,11237],["assets/minecraft/sounds/block/pointed_dripstone/drip_water12.ogg",50714131,15798],["assets/minecraft/sounds/block/pointed_dripstone/drip_water13.ogg",50730008,15240],["assets/minecraft/sounds/block/pointed_dripstone/drip_water14.ogg",50745327,16594],["assets/minecraft/sounds/block/pointed_dripstone/drip_water15.ogg",50762000,17261],["assets/minecraft/sounds/block/pointed_dripstone/drip_water2.ogg",50779339,18115],["assets/minecraft/sounds/block/pointed_dripstone/drip_water3.ogg",50797532,10564],["assets/minecraft/sounds/block/pointed_dripstone/drip_water4.ogg",50808174,10136],["assets/minecraft/sounds/block/pointed_dripstone/drip_water5.ogg",50818388,10087],["assets/minecraft/sounds/block/pointed_dripstone/drip_water6.ogg",50828553,10519],["assets/minecraft/sounds/block/pointed_dripstone/drip_water7.ogg",50839150,17628],["assets/minecraft/sounds/block/pointed_dripstone/drip_water8.ogg",50856856,13262],["assets/minecraft/sounds/block/pointed_dripstone/drip_water9.ogg",50870196,12490],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron1.ogg",50882773,22179],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron2.ogg",50905039,19684],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron3.ogg",50924810,23233],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron4.ogg",50948130,21765],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron5.ogg",50969982,20856],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron6.ogg",50990925,22176],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron7.ogg",51013188,17159],["assets/minecraft/sounds/block/pointed_dripstone/drip_water_cauldron8.ogg",51030434,19956],["assets/minecraft/sounds/block/pointed_dripstone/land1.ogg",51050462,24812],["assets/minecraft/sounds/block/pointed_dripstone/land2.ogg",51075346,25346],["assets/minecraft/sounds/block/pointed_dripstone/land3.ogg",51100764,30838],["assets/minecraft/sounds/block/pointed_dripstone/land4.ogg",51131674,30225],["assets/minecraft/sounds/block/pointed_dripstone/land5.ogg",51161971,31872],["assets/minecraft/sounds/block/powder_snow/break1.ogg",51193910,16030],["assets/minecraft/sounds/block/powder_snow/break2.ogg",51210007,15947],["assets/minecraft/sounds/block/powder_snow/break3.ogg",51226021,20430],["assets/minecraft/sounds/block/powder_snow/break4.ogg",51246518,20128],["assets/minecraft/sounds/block/powder_snow/break5.ogg",51266713,17235],["assets/minecraft/sounds/block/powder_snow/break6.ogg",51284015,18491],["assets/minecraft/sounds/block/powder_snow/break7.ogg",51302573,19034],["assets/minecraft/sounds/block/powder_snow/step1.ogg",51321673,23325],["assets/minecraft/sounds/block/powder_snow/step10.ogg",51345065,32233],["assets/minecraft/sounds/block/powder_snow/step2.ogg",51377364,18520],["assets/minecraft/sounds/block/powder_snow/step3.ogg",51395950,21673],["assets/minecraft/sounds/block/powder_snow/step4.ogg",51417689,25462],["assets/minecraft/sounds/block/powder_snow/step5.ogg",51443217,26089],["assets/minecraft/sounds/block/powder_snow/step6.ogg",51469372,23997],["assets/minecraft/sounds/block/powder_snow/step7.ogg",51493435,23058],["assets/minecraft/sounds/block/powder_snow/step8.ogg",51516559,22844],["assets/minecraft/sounds/block/powder_snow/step9.ogg",51539469,25453],["assets/minecraft/sounds/block/pumpkin/carve1.ogg",51564985,18080],["assets/minecraft/sounds/block/pumpkin/carve2.ogg",51583128,17040],["assets/minecraft/sounds/block/respawn_anchor/ambient1.ogg",51600240,101775],["assets/minecraft/sounds/block/respawn_anchor/ambient2.ogg",51702087,113082],["assets/minecraft/sounds/block/respawn_anchor/ambient3.ogg",51815241,129200],["assets/minecraft/sounds/block/respawn_anchor/charge1.ogg",51944512,103402],["assets/minecraft/sounds/block/respawn_anchor/charge2.ogg",52047985,75978],["assets/minecraft/sounds/block/respawn_anchor/charge3.ogg",52124034,88407],["assets/minecraft/sounds/block/respawn_anchor/deplete1.ogg",52212513,59960],["assets/minecraft/sounds/block/respawn_anchor/deplete2.ogg",52272545,60532],["assets/minecraft/sounds/block/respawn_anchor/set_spawn1.ogg",52333151,74667],["assets/minecraft/sounds/block/respawn_anchor/set_spawn2.ogg",52407892,74465],["assets/minecraft/sounds/block/respawn_anchor/set_spawn3.ogg",52482431,83021],["assets/minecraft/sounds/block/rooted_dirt/break1.ogg",52565519,21014],["assets/minecraft/sounds/block/rooted_dirt/break2.ogg",52586600,23101],["assets/minecraft/sounds/block/rooted_dirt/break3.ogg",52609768,18060],["assets/minecraft/sounds/block/rooted_dirt/break4.ogg",52627895,17312],["assets/minecraft/sounds/block/rooted_dirt/step1.ogg",52645273,24117],["assets/minecraft/sounds/block/rooted_dirt/step2.ogg",52669456,23728],["assets/minecraft/sounds/block/rooted_dirt/step3.ogg",52693250,19987],["assets/minecraft/sounds/block/rooted_dirt/step4.ogg",52713303,23891],["assets/minecraft/sounds/block/rooted_dirt/step5.ogg",52737260,21706],["assets/minecraft/sounds/block/rooted_dirt/step6.ogg",52759032,21068],["assets/minecraft/sounds/block/roots/break1.ogg",52780161,27622],["assets/minecraft/sounds/block/roots/break2.ogg",52807844,21404],["assets/minecraft/sounds/block/roots/break3.ogg",52829309,24247],["assets/minecraft/sounds/block/roots/break4.ogg",52853617,19701],["assets/minecraft/sounds/block/roots/break5.ogg",52873379,17571],["assets/minecraft/sounds/block/roots/break6.ogg",52891011,21125],["assets/minecraft/sounds/block/roots/step1.ogg",52912196,18205],["assets/minecraft/sounds/block/roots/step2.ogg",52930461,16319],["assets/minecraft/sounds/block/roots/step3.ogg",52946840,18881],["assets/minecraft/sounds/block/roots/step4.ogg",52965781,19208],["assets/minecraft/sounds/block/roots/step5.ogg",52985049,16890],["assets/minecraft/sounds/block/scaffold/place1.ogg",53002003,12166],["assets/minecraft/sounds/block/scaffold/place2.ogg",53014233,10491],["assets/minecraft/sounds/block/scaffold/place3.ogg",53024788,11794],["assets/minecraft/sounds/block/scaffold/place4.ogg",53036646,10857],["assets/minecraft/sounds/block/sculk/step1.ogg",53047563,27031],["assets/minecraft/sounds/block/sculk/step2.ogg",53074654,32975],["assets/minecraft/sounds/block/sculk/step3.ogg",53107689,31702],["assets/minecraft/sounds/block/sculk/step4.ogg",53139451,48104],["assets/minecraft/sounds/block/sculk/step5.ogg",53187615,32487],["assets/minecraft/sounds/block/sculk/step6.ogg",53220162,31072],["assets/minecraft/sounds/block/sculk_sensor/break1.ogg",53251302,50604],["assets/minecraft/sounds/block/sculk_sensor/break2.ogg",53301974,43143],["assets/minecraft/sounds/block/sculk_sensor/break3.ogg",53345185,46174],["assets/minecraft/sounds/block/sculk_sensor/break4.ogg",53391427,49048],["assets/minecraft/sounds/block/sculk_sensor/break5.ogg",53440543,49323],["assets/minecraft/sounds/block/sculk_sensor/place1.ogg",53489934,32669],["assets/minecraft/sounds/block/sculk_sensor/place2.ogg",53522671,34106],["assets/minecraft/sounds/block/sculk_sensor/place3.ogg",53556845,35018],["assets/minecraft/sounds/block/sculk_sensor/place4.ogg",53591931,34926],["assets/minecraft/sounds/block/sculk_sensor/place5.ogg",53626925,31547],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking1.ogg",53658549,12287],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking2.ogg",53670913,13337],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking3.ogg",53684327,12310],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking4.ogg",53696714,14777],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking5.ogg",53711568,10206],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking6.ogg",53721851,11430],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking_stop1.ogg",53733363,19370],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking_stop2.ogg",53752815,21727],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking_stop3.ogg",53774624,20024],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking_stop4.ogg",53794730,20336],["assets/minecraft/sounds/block/sculk_sensor/sculk_clicking_stop5.ogg",53815148,19481],["assets/minecraft/sounds/block/shroomlight/break1.ogg",53834696,24294],["assets/minecraft/sounds/block/shroomlight/break2.ogg",53859057,24509],["assets/minecraft/sounds/block/shroomlight/break3.ogg",53883633,21923],["assets/minecraft/sounds/block/shroomlight/break4.ogg",53905623,22662],["assets/minecraft/sounds/block/shroomlight/break5.ogg",53928352,23013],["assets/minecraft/sounds/block/shroomlight/step1.ogg",53951431,33373],["assets/minecraft/sounds/block/shroomlight/step2.ogg",53984870,36800],["assets/minecraft/sounds/block/shroomlight/step3.ogg",54021736,26643],["assets/minecraft/sounds/block/shroomlight/step4.ogg",54048445,33335],["assets/minecraft/sounds/block/shroomlight/step5.ogg",54081846,27775],["assets/minecraft/sounds/block/shroomlight/step6.ogg",54109687,28955],["assets/minecraft/sounds/block/shulker_box/close.ogg",54138708,8936],["assets/minecraft/sounds/block/shulker_box/open.ogg",54147709,9352],["assets/minecraft/sounds/block/smithing_table/smithing_table1.ogg",54157140,17017],["assets/minecraft/sounds/block/smithing_table/smithing_table2.ogg",54174236,15567],["assets/minecraft/sounds/block/smithing_table/smithing_table3.ogg",54189882,19309],["assets/minecraft/sounds/block/smoker/smoker1.ogg",54209254,90457],["assets/minecraft/sounds/block/smoker/smoker2.ogg",54299774,97645],["assets/minecraft/sounds/block/smoker/smoker3.ogg",54397482,100382],["assets/minecraft/sounds/block/smoker/smoker4.ogg",54497927,97324],["assets/minecraft/sounds/block/smoker/smoker5.ogg",54595314,110230],["assets/minecraft/sounds/block/soul_sand/break1.ogg",54705609,27476],["assets/minecraft/sounds/block/soul_sand/break2.ogg",54733150,24570],["assets/minecraft/sounds/block/soul_sand/break3.ogg",54757785,23931],["assets/minecraft/sounds/block/soul_sand/break4.ogg",54781781,23643],["assets/minecraft/sounds/block/soul_sand/break5.ogg",54805489,22073],["assets/minecraft/sounds/block/soul_sand/break6.ogg",54827627,28300],["assets/minecraft/sounds/block/soul_sand/break7.ogg",54855992,31607],["assets/minecraft/sounds/block/soul_sand/break8.ogg",54887664,29945],["assets/minecraft/sounds/block/soul_sand/break9.ogg",54917674,25753],["assets/minecraft/sounds/block/soul_sand/step1.ogg",54943491,20203],["assets/minecraft/sounds/block/soul_sand/step2.ogg",54963758,16959],["assets/minecraft/sounds/block/soul_sand/step3.ogg",54980781,19075],["assets/minecraft/sounds/block/soul_sand/step4.ogg",54999920,18398],["assets/minecraft/sounds/block/soul_sand/step5.ogg",55018382,25320],["assets/minecraft/sounds/block/soul_soil/break1.ogg",55043767,29180],["assets/minecraft/sounds/block/soul_soil/break2.ogg",55073012,28641],["assets/minecraft/sounds/block/soul_soil/break3.ogg",55101718,30457],["assets/minecraft/sounds/block/soul_soil/break4.ogg",55132240,28404],["assets/minecraft/sounds/block/soul_soil/break5.ogg",55160709,36204],["assets/minecraft/sounds/block/soul_soil/break6.ogg",55196978,31378],["assets/minecraft/sounds/block/soul_soil/step1.ogg",55228420,15632],["assets/minecraft/sounds/block/soul_soil/step2.ogg",55244116,19607],["assets/minecraft/sounds/block/soul_soil/step3.ogg",55263787,20725],["assets/minecraft/sounds/block/soul_soil/step4.ogg",55284576,20979],["assets/minecraft/sounds/block/soul_soil/step5.ogg",55305619,25519],["assets/minecraft/sounds/block/spore_blossom/break1.ogg",55331207,18837],["assets/minecraft/sounds/block/spore_blossom/break2.ogg",55350113,20292],["assets/minecraft/sounds/block/spore_blossom/break3.ogg",55370474,16558],["assets/minecraft/sounds/block/spore_blossom/break4.ogg",55387101,13415],["assets/minecraft/sounds/block/spore_blossom/break5.ogg",55400585,15439],["assets/minecraft/sounds/block/spore_blossom/step1.ogg",55416092,19097],["assets/minecraft/sounds/block/spore_blossom/step2.ogg",55435257,18951],["assets/minecraft/sounds/block/spore_blossom/step3.ogg",55454276,16950],["assets/minecraft/sounds/block/spore_blossom/step4.ogg",55471294,18528],["assets/minecraft/sounds/block/spore_blossom/step5.ogg",55489890,18451],["assets/minecraft/sounds/block/spore_blossom/step6.ogg",55508409,18154],["assets/minecraft/sounds/block/stem/break1.ogg",55526623,21325],["assets/minecraft/sounds/block/stem/break2.ogg",55548008,20530],["assets/minecraft/sounds/block/stem/break3.ogg",55568598,22808],["assets/minecraft/sounds/block/stem/break4.ogg",55591466,20764],["assets/minecraft/sounds/block/stem/break5.ogg",55612290,20823],["assets/minecraft/sounds/block/stem/break6.ogg",55633173,19901],["assets/minecraft/sounds/block/stem/step1.ogg",55653133,26370],["assets/minecraft/sounds/block/stem/step2.ogg",55679562,21702],["assets/minecraft/sounds/block/stem/step3.ogg",55701323,22910],["assets/minecraft/sounds/block/stem/step4.ogg",55724292,24853],["assets/minecraft/sounds/block/stem/step5.ogg",55749204,23639],["assets/minecraft/sounds/block/stem/step6.ogg",55772902,22331],["assets/minecraft/sounds/block/sweet_berry_bush/break1.ogg",55795305,15581],["assets/minecraft/sounds/block/sweet_berry_bush/break2.ogg",55810958,16637],["assets/minecraft/sounds/block/sweet_berry_bush/break3.ogg",55827667,14841],["assets/minecraft/sounds/block/sweet_berry_bush/break4.ogg",55842580,15807],["assets/minecraft/sounds/block/sweet_berry_bush/place1.ogg",55858459,12199],["assets/minecraft/sounds/block/sweet_berry_bush/place2.ogg",55870730,13278],["assets/minecraft/sounds/block/sweet_berry_bush/place3.ogg",55884080,12993],["assets/minecraft/sounds/block/sweet_berry_bush/place4.ogg",55897145,13031],["assets/minecraft/sounds/block/sweet_berry_bush/place5.ogg",55910248,13401],["assets/minecraft/sounds/block/sweet_berry_bush/place6.ogg",55923721,13001],["assets/minecraft/sounds/block/tuff/break1.ogg",55936782,15600],["assets/minecraft/sounds/block/tuff/break2.ogg",55952442,15303],["assets/minecraft/sounds/block/tuff/break3.ogg",55967805,15539],["assets/minecraft/sounds/block/tuff/break4.ogg",55983404,14452],["assets/minecraft/sounds/block/tuff/break5.ogg",55997916,15893],["assets/minecraft/sounds/block/tuff/step1.ogg",56013868,17767],["assets/minecraft/sounds/block/tuff/step2.ogg",56031694,14858],["assets/minecraft/sounds/block/tuff/step3.ogg",56046611,12874],["assets/minecraft/sounds/block/tuff/step4.ogg",56059544,15904],["assets/minecraft/sounds/block/tuff/step5.ogg",56075507,15363],["assets/minecraft/sounds/block/tuff/step6.ogg",56090929,15679],["assets/minecraft/sounds/block/vine/break1.ogg",56106668,15764],["assets/minecraft/sounds/block/vine/break2.ogg",56122492,15210],["assets/minecraft/sounds/block/vine/break3.ogg",56137762,15628],["assets/minecraft/sounds/block/vine/break4.ogg",56153450,16962],["assets/minecraft/sounds/block/vine/climb1.ogg",56170472,18586],["assets/minecraft/sounds/block/vine/climb2.ogg",56189118,17825],["assets/minecraft/sounds/block/vine/climb3.ogg",56207003,16412],["assets/minecraft/sounds/block/vine/climb4.ogg",56223475,18601],["assets/minecraft/sounds/block/vine/climb5.ogg",56242136,20430],["assets/minecraft/sounds/block/waterlily/place1.ogg",56262631,5165],["assets/minecraft/sounds/block/waterlily/place2.ogg",56267861,5034],["assets/minecraft/sounds/block/waterlily/place3.ogg",56272960,5292],["assets/minecraft/sounds/block/waterlily/place4.ogg",56278317,5114],["assets/minecraft/sounds/block/wooden_door/close.ogg",56283497,6789],["assets/minecraft/sounds/block/wooden_door/close2.ogg",56290353,6504],["assets/minecraft/sounds/block/wooden_door/close3.ogg",56296924,6427],["assets/minecraft/sounds/block/wooden_door/close4.ogg",56303418,6363],["assets/minecraft/sounds/block/wooden_door/close5.ogg",56309848,11754],["assets/minecraft/sounds/block/wooden_door/close6.ogg",56321669,12570],["assets/minecraft/sounds/block/wooden_door/open.ogg",56334304,8011],["assets/minecraft/sounds/block/wooden_door/open2.ogg",56342381,7320],["assets/minecraft/sounds/block/wooden_door/open3.ogg",56349767,6820],["assets/minecraft/sounds/block/wooden_door/open4.ogg",56356653,7472],["assets/minecraft/sounds/block/wooden_trapdoor/close1.ogg",56364196,5519],["assets/minecraft/sounds/block/wooden_trapdoor/close2.ogg",56369786,5280],["assets/minecraft/sounds/block/wooden_trapdoor/close3.ogg",56375137,4887],["assets/minecraft/sounds/block/wooden_trapdoor/open1.ogg",56380094,5295],["assets/minecraft/sounds/block/wooden_trapdoor/open2.ogg",56385459,5389],["assets/minecraft/sounds/block/wooden_trapdoor/open3.ogg",56390918,5907],["assets/minecraft/sounds/block/wooden_trapdoor/open4.ogg",56396895,5788],["assets/minecraft/sounds/block/wooden_trapdoor/open5.ogg",56402753,5760],["assets/minecraft/sounds/damage/fallbig.ogg",56408570,6079],["assets/minecraft/sounds/damage/fallsmall.ogg",56414708,5232],["assets/minecraft/sounds/damage/hit1.ogg",56419994,6539],["assets/minecraft/sounds/damage/hit2.ogg",56426587,6227],["assets/minecraft/sounds/damage/hit3.ogg",56432868,7660],["assets/minecraft/sounds/dig/cloth1.ogg",56440581,4832],["assets/minecraft/sounds/dig/cloth2.ogg",56445466,4862],["assets/minecraft/sounds/dig/cloth3.ogg",56450381,4897],["assets/minecraft/sounds/dig/cloth4.ogg",56455331,4844],["assets/minecraft/sounds/dig/coral1.ogg",56460228,15927],["assets/minecraft/sounds/dig/coral2.ogg",56476208,15406],["assets/minecraft/sounds/dig/coral3.ogg",56491667,19164],["assets/minecraft/sounds/dig/coral4.ogg",56510884,15066],["assets/minecraft/sounds/dig/grass1.ogg",56526003,7468],["assets/minecraft/sounds/dig/grass2.ogg",56533524,7691],["assets/minecraft/sounds/dig/grass3.ogg",56541268,7194],["assets/minecraft/sounds/dig/grass4.ogg",56548515,7163],["assets/minecraft/sounds/dig/gravel1.ogg",56555732,6851],["assets/minecraft/sounds/dig/gravel2.ogg",56562637,7501],["assets/minecraft/sounds/dig/gravel3.ogg",56570192,6905],["assets/minecraft/sounds/dig/gravel4.ogg",56577151,6728],["assets/minecraft/sounds/dig/sand1.ogg",56583931,5543],["assets/minecraft/sounds/dig/sand2.ogg",56589526,5553],["assets/minecraft/sounds/dig/sand3.ogg",56595131,5552],["assets/minecraft/sounds/dig/sand4.ogg",56600735,5491],["assets/minecraft/sounds/dig/snow1.ogg",56606278,6532],["assets/minecraft/sounds/dig/snow2.ogg",56612862,6567],["assets/minecraft/sounds/dig/snow3.ogg",56619481,6540],["assets/minecraft/sounds/dig/snow4.ogg",56626073,6501],["assets/minecraft/sounds/dig/stone1.ogg",56632627,6695],["assets/minecraft/sounds/dig/stone2.ogg",56639375,6728],["assets/minecraft/sounds/dig/stone3.ogg",56646156,6627],["assets/minecraft/sounds/dig/stone4.ogg",56652836,6516],["assets/minecraft/sounds/dig/wet_grass1.ogg",56659409,12296],["assets/minecraft/sounds/dig/wet_grass2.ogg",56671762,15031],["assets/minecraft/sounds/dig/wet_grass3.ogg",56686850,16352],["assets/minecraft/sounds/dig/wet_grass4.ogg",56703259,13200],["assets/minecraft/sounds/dig/wood1.ogg",56716511,6541],["assets/minecraft/sounds/dig/wood2.ogg",56723104,6294],["assets/minecraft/sounds/dig/wood3.ogg",56729450,6604],["assets/minecraft/sounds/dig/wood4.ogg",56736106,6817],["assets/minecraft/sounds/enchant/soulspeed/soulspeed1.ogg",56742994,74912],["assets/minecraft/sounds/enchant/soulspeed/soulspeed10.ogg",56817978,66602],["assets/minecraft/sounds/enchant/soulspeed/soulspeed11.ogg",56884652,51137],["assets/minecraft/sounds/enchant/soulspeed/soulspeed12.ogg",56935861,54491],["assets/minecraft/sounds/enchant/soulspeed/soulspeed13.ogg",56990424,56718],["assets/minecraft/sounds/enchant/soulspeed/soulspeed2.ogg",57047213,44313],["assets/minecraft/sounds/enchant/soulspeed/soulspeed3.ogg",57091597,49310],["assets/minecraft/sounds/enchant/soulspeed/soulspeed4.ogg",57140978,63051],["assets/minecraft/sounds/enchant/soulspeed/soulspeed5.ogg",57204100,56464],["assets/minecraft/sounds/enchant/soulspeed/soulspeed6.ogg",57260635,58816],["assets/minecraft/sounds/enchant/soulspeed/soulspeed7.ogg",57319522,69773],["assets/minecraft/sounds/enchant/soulspeed/soulspeed8.ogg",57389366,64895],["assets/minecraft/sounds/enchant/soulspeed/soulspeed9.ogg",57454332,60922],["assets/minecraft/sounds/enchant/thorns/hit1.ogg",57515316,6662],["assets/minecraft/sounds/enchant/thorns/hit2.ogg",57522040,7228],["assets/minecraft/sounds/enchant/thorns/hit3.ogg",57529330,7976],["assets/minecraft/sounds/enchant/thorns/hit4.ogg",57537368,8269],["assets/minecraft/sounds/entity/armorstand/break1.ogg",57545704,7891],["assets/minecraft/sounds/entity/armorstand/break2.ogg",57553662,6862],["assets/minecraft/sounds/entity/armorstand/break3.ogg",57560591,6713],["assets/minecraft/sounds/entity/armorstand/break4.ogg",57567371,6292],["assets/minecraft/sounds/entity/armorstand/hit1.ogg",57573728,7423],["assets/minecraft/sounds/entity/armorstand/hit2.ogg",57581216,6503],["assets/minecraft/sounds/entity/armorstand/hit3.ogg",57587784,6075],["assets/minecraft/sounds/entity/armorstand/hit4.ogg",57593924,6078],["assets/minecraft/sounds/entity/boat/paddle_land1.ogg",57600069,7729],["assets/minecraft/sounds/entity/boat/paddle_land2.ogg",57607865,8564],["assets/minecraft/sounds/entity/boat/paddle_land3.ogg",57616496,9190],["assets/minecraft/sounds/entity/boat/paddle_land4.ogg",57625753,10194],["assets/minecraft/sounds/entity/boat/paddle_land5.ogg",57636014,9302],["assets/minecraft/sounds/entity/boat/paddle_land6.ogg",57645383,10157],["assets/minecraft/sounds/entity/boat/paddle_water1.ogg",57655608,11088],["assets/minecraft/sounds/entity/boat/paddle_water2.ogg",57666764,10525],["assets/minecraft/sounds/entity/boat/paddle_water3.ogg",57677357,12560],["assets/minecraft/sounds/entity/boat/paddle_water4.ogg",57689985,12127],["assets/minecraft/sounds/entity/boat/paddle_water5.ogg",57702180,14006],["assets/minecraft/sounds/entity/boat/paddle_water6.ogg",57716254,12755],["assets/minecraft/sounds/entity/boat/paddle_water7.ogg",57729077,10165],["assets/minecraft/sounds/entity/boat/paddle_water8.ogg",57739310,11071],["assets/minecraft/sounds/entity/bobber/castfast.ogg",57750446,6791],["assets/minecraft/sounds/entity/bobber/retrieve1.ogg",57757303,6788],["assets/minecraft/sounds/entity/bobber/retrieve2.ogg",57764157,7034],["assets/minecraft/sounds/entity/bobber/retrieve3.ogg",57771257,4784],["assets/minecraft/sounds/entity/cow/milk1.ogg",57776100,14489],["assets/minecraft/sounds/entity/cow/milk2.ogg",57790648,13302],["assets/minecraft/sounds/entity/cow/milk3.ogg",57804009,13332],["assets/minecraft/sounds/entity/endereye/dead1.ogg",57817405,20829],["assets/minecraft/sounds/entity/endereye/dead2.ogg",57838298,21900],["assets/minecraft/sounds/entity/endereye/endereye_launch1.ogg",57860273,16925],["assets/minecraft/sounds/entity/endereye/endereye_launch2.ogg",57877273,16007],["assets/minecraft/sounds/entity/fish/flop1.ogg",57893340,14125],["assets/minecraft/sounds/entity/fish/flop2.ogg",57907525,15242],["assets/minecraft/sounds/entity/fish/flop3.ogg",57922827,11320],["assets/minecraft/sounds/entity/fish/flop4.ogg",57934207,12102],["assets/minecraft/sounds/entity/fish/hurt1.ogg",57946369,17697],["assets/minecraft/sounds/entity/fish/hurt2.ogg",57964126,19945],["assets/minecraft/sounds/entity/fish/hurt3.ogg",57984131,13973],["assets/minecraft/sounds/entity/fish/hurt4.ogg",57998164,21995],["assets/minecraft/sounds/entity/fish/swim1.ogg",58020219,9227],["assets/minecraft/sounds/entity/fish/swim2.ogg",58029506,9540],["assets/minecraft/sounds/entity/fish/swim3.ogg",58039106,9868],["assets/minecraft/sounds/entity/fish/swim4.ogg",58049034,7836],["assets/minecraft/sounds/entity/fish/swim5.ogg",58056930,26205],["assets/minecraft/sounds/entity/fish/swim6.ogg",58083195,33056],["assets/minecraft/sounds/entity/fish/swim7.ogg",58116311,29823],["assets/minecraft/sounds/entity/glow_squid/ambient1.ogg",58146203,70950],["assets/minecraft/sounds/entity/glow_squid/ambient2.ogg",58217222,65801],["assets/minecraft/sounds/entity/glow_squid/ambient3.ogg",58283092,71518],["assets/minecraft/sounds/entity/glow_squid/ambient4.ogg",58354679,59702],["assets/minecraft/sounds/entity/glow_squid/ambient5.ogg",58414450,73548],["assets/minecraft/sounds/entity/glow_squid/death1.ogg",58488065,66710],["assets/minecraft/sounds/entity/glow_squid/death2.ogg",58554842,61730],["assets/minecraft/sounds/entity/glow_squid/death3.ogg",58616639,57446],["assets/minecraft/sounds/entity/glow_squid/hurt1.ogg",58674151,37160],["assets/minecraft/sounds/entity/glow_squid/hurt2.ogg",58711377,39060],["assets/minecraft/sounds/entity/glow_squid/hurt3.ogg",58750503,36082],["assets/minecraft/sounds/entity/glow_squid/hurt4.ogg",58786651,34763],["assets/minecraft/sounds/entity/glow_squid/squirt1.ogg",58821482,60200],["assets/minecraft/sounds/entity/glow_squid/squirt2.ogg",58881750,60020],["assets/minecraft/sounds/entity/glow_squid/squirt3.ogg",58941838,61784],["assets/minecraft/sounds/entity/guardian/ambient1.ogg",59003689,15061],["assets/minecraft/sounds/entity/guardian/ambient2.ogg",59018817,14776],["assets/minecraft/sounds/entity/guardian/ambient3.ogg",59033660,13395],["assets/minecraft/sounds/entity/guardian/ambient4.ogg",59047122,12793],["assets/minecraft/sounds/entity/horse/eat1.ogg",59059975,8581],["assets/minecraft/sounds/entity/horse/eat2.ogg",59068616,6990],["assets/minecraft/sounds/entity/horse/eat3.ogg",59075666,7073],["assets/minecraft/sounds/entity/horse/eat4.ogg",59082799,7143],["assets/minecraft/sounds/entity/horse/eat5.ogg",59090002,6249],["assets/minecraft/sounds/entity/itemframe/add_item1.ogg",59096320,4404],["assets/minecraft/sounds/entity/itemframe/add_item2.ogg",59100793,4303],["assets/minecraft/sounds/entity/itemframe/add_item3.ogg",59105165,4488],["assets/minecraft/sounds/entity/itemframe/add_item4.ogg",59109722,4581],["assets/minecraft/sounds/entity/itemframe/break1.ogg",59114369,4907],["assets/minecraft/sounds/entity/itemframe/break2.ogg",59119342,4980],["assets/minecraft/sounds/entity/itemframe/break3.ogg",59124388,4956],["assets/minecraft/sounds/entity/itemframe/place1.ogg",59129410,5362],["assets/minecraft/sounds/entity/itemframe/place2.ogg",59134838,5009],["assets/minecraft/sounds/entity/itemframe/place3.ogg",59139913,5218],["assets/minecraft/sounds/entity/itemframe/place4.ogg",59145197,4542],["assets/minecraft/sounds/entity/itemframe/remove_item1.ogg",59149811,4179],["assets/minecraft/sounds/entity/itemframe/remove_item2.ogg",59154062,4439],["assets/minecraft/sounds/entity/itemframe/remove_item3.ogg",59158573,4347],["assets/minecraft/sounds/entity/itemframe/remove_item4.ogg",59162992,4311],["assets/minecraft/sounds/entity/itemframe/rotate_item1.ogg",59167375,4097],["assets/minecraft/sounds/entity/itemframe/rotate_item2.ogg",59171544,4004],["assets/minecraft/sounds/entity/itemframe/rotate_item3.ogg",59175620,4021],["assets/minecraft/sounds/entity/itemframe/rotate_item4.ogg",59179713,4075],["assets/minecraft/sounds/entity/leashknot/break1.ogg",59183854,6632],["assets/minecraft/sounds/entity/leashknot/break2.ogg",59190552,7237],["assets/minecraft/sounds/entity/leashknot/break3.ogg",59197855,7741],["assets/minecraft/sounds/entity/leashknot/place1.ogg",59205662,6186],["assets/minecraft/sounds/entity/leashknot/place2.ogg",59211914,5924],["assets/minecraft/sounds/entity/leashknot/place3.ogg",59217904,6367],["assets/minecraft/sounds/entity/painting/break1.ogg",59224336,5644],["assets/minecraft/sounds/entity/painting/break2.ogg",59230045,5380],["assets/minecraft/sounds/entity/painting/break3.ogg",59235490,5225],["assets/minecraft/sounds/entity/painting/place1.ogg",59240780,4609],["assets/minecraft/sounds/entity/painting/place2.ogg",59245454,4720],["assets/minecraft/sounds/entity/painting/place3.ogg",59250239,4708],["assets/minecraft/sounds/entity/painting/place4.ogg",59255012,4920],["assets/minecraft/sounds/entity/player/attack/crit1.ogg",59260001,8223],["assets/minecraft/sounds/entity/player/attack/crit2.ogg",59268293,9783],["assets/minecraft/sounds/entity/player/attack/crit3.ogg",59278145,8273],["assets/minecraft/sounds/entity/player/attack/knockback1.ogg",59286492,8148],["assets/minecraft/sounds/entity/player/attack/knockback2.ogg",59294714,7428],["assets/minecraft/sounds/entity/player/attack/knockback3.ogg",59302216,8234],["assets/minecraft/sounds/entity/player/attack/knockback4.ogg",59310524,8442],["assets/minecraft/sounds/entity/player/attack/strong1.ogg",59319037,5194],["assets/minecraft/sounds/entity/player/attack/strong2.ogg",59324302,5782],["assets/minecraft/sounds/entity/player/attack/strong3.ogg",59330155,5252],["assets/minecraft/sounds/entity/player/attack/strong4.ogg",59335478,5460],["assets/minecraft/sounds/entity/player/attack/strong5.ogg",59341009,5664],["assets/minecraft/sounds/entity/player/attack/strong6.ogg",59346744,5122],["assets/minecraft/sounds/entity/player/attack/sweep1.ogg",59351936,5546],["assets/minecraft/sounds/entity/player/attack/sweep2.ogg",59357552,5398],["assets/minecraft/sounds/entity/player/attack/sweep3.ogg",59363020,5238],["assets/minecraft/sounds/entity/player/attack/sweep4.ogg",59368328,4969],["assets/minecraft/sounds/entity/player/attack/sweep5.ogg",59373367,5329],["assets/minecraft/sounds/entity/player/attack/sweep6.ogg",59378766,5117],["assets/minecraft/sounds/entity/player/attack/sweep7.ogg",59383953,5515],["assets/minecraft/sounds/entity/player/attack/weak1.ogg",59389537,4337],["assets/minecraft/sounds/entity/player/attack/weak2.ogg",59393943,4260],["assets/minecraft/sounds/entity/player/attack/weak3.ogg",59398272,4463],["assets/minecraft/sounds/entity/player/attack/weak4.ogg",59402804,4525],["assets/minecraft/sounds/entity/player/hurt/berrybush_hurt1.ogg",59407406,4974],["assets/minecraft/sounds/entity/player/hurt/berrybush_hurt2.ogg",59412457,5310],["assets/minecraft/sounds/entity/player/hurt/drown1.ogg",59417835,12495],["assets/minecraft/sounds/entity/player/hurt/drown2.ogg",59430398,12677],["assets/minecraft/sounds/entity/player/hurt/drown3.ogg",59443143,9420],["assets/minecraft/sounds/entity/player/hurt/drown4.ogg",59452631,13406],["assets/minecraft/sounds/entity/player/hurt/fire_hurt1.ogg",59466109,18677],["assets/minecraft/sounds/entity/player/hurt/fire_hurt2.ogg",59484858,16723],["assets/minecraft/sounds/entity/player/hurt/fire_hurt3.ogg",59501653,16619],["assets/minecraft/sounds/entity/player/hurt/freeze_hurt1.ogg",59518346,38239],["assets/minecraft/sounds/entity/player/hurt/freeze_hurt2.ogg",59556659,40992],["assets/minecraft/sounds/entity/player/hurt/freeze_hurt3.ogg",59597725,40262],["assets/minecraft/sounds/entity/player/hurt/freeze_hurt4.ogg",59638061,34534],["assets/minecraft/sounds/entity/player/hurt/freeze_hurt5.ogg",59672669,33026],["assets/minecraft/sounds/entity/pufferfish/blow_out1.ogg",59705765,16965],["assets/minecraft/sounds/entity/pufferfish/blow_out2.ogg",59722800,16726],["assets/minecraft/sounds/entity/pufferfish/blow_up1.ogg",59739595,11374],["assets/minecraft/sounds/entity/pufferfish/blow_up2.ogg",59751038,11791],["assets/minecraft/sounds/entity/pufferfish/death1.ogg",59762896,19780],["assets/minecraft/sounds/entity/pufferfish/death2.ogg",59782743,22353],["assets/minecraft/sounds/entity/pufferfish/flop1.ogg",59805162,18101],["assets/minecraft/sounds/entity/pufferfish/flop2.ogg",59823329,17795],["assets/minecraft/sounds/entity/pufferfish/flop3.ogg",59841190,15913],["assets/minecraft/sounds/entity/pufferfish/flop4.ogg",59857169,16456],["assets/minecraft/sounds/entity/pufferfish/hurt1.ogg",59873691,19849],["assets/minecraft/sounds/entity/pufferfish/hurt2.ogg",59893606,19182],["assets/minecraft/sounds/entity/pufferfish/sting1.ogg",59912855,36392],["assets/minecraft/sounds/entity/pufferfish/sting2.ogg",59949314,36896],["assets/minecraft/sounds/entity/rabbit/attack1.ogg",59986274,7443],["assets/minecraft/sounds/entity/rabbit/attack2.ogg",59993781,7268],["assets/minecraft/sounds/entity/rabbit/attack3.ogg",60001113,9299],["assets/minecraft/sounds/entity/rabbit/attack4.ogg",60010476,8857],["assets/minecraft/sounds/entity/shulker/ambient1.ogg",60019399,7078],["assets/minecraft/sounds/entity/shulker/ambient2.ogg",60026543,7333],["assets/minecraft/sounds/entity/shulker/ambient3.ogg",60033942,6148],["assets/minecraft/sounds/entity/shulker/ambient4.ogg",60040156,7371],["assets/minecraft/sounds/entity/shulker/ambient5.ogg",60047593,7116],["assets/minecraft/sounds/entity/shulker/ambient6.ogg",60054775,7554],["assets/minecraft/sounds/entity/shulker/ambient7.ogg",60062395,8240],["assets/minecraft/sounds/entity/shulker/close1.ogg",60070699,5475],["assets/minecraft/sounds/entity/shulker/close2.ogg",60076238,5343],["assets/minecraft/sounds/entity/shulker/close3.ogg",60081645,5431],["assets/minecraft/sounds/entity/shulker/close4.ogg",60087140,5179],["assets/minecraft/sounds/entity/shulker/close5.ogg",60092383,5376],["assets/minecraft/sounds/entity/shulker/death1.ogg",60097823,13893],["assets/minecraft/sounds/entity/shulker/death2.ogg",60111780,11278],["assets/minecraft/sounds/entity/shulker/death3.ogg",60123122,9857],["assets/minecraft/sounds/entity/shulker/death4.ogg",60133043,11596],["assets/minecraft/sounds/entity/shulker/hurt1.ogg",60144702,5465],["assets/minecraft/sounds/entity/shulker/hurt2.ogg",60150230,6371],["assets/minecraft/sounds/entity/shulker/hurt3.ogg",60156664,6445],["assets/minecraft/sounds/entity/shulker/hurt4.ogg",60163172,6044],["assets/minecraft/sounds/entity/shulker/hurt_closed1.ogg",60169286,4583],["assets/minecraft/sounds/entity/shulker/hurt_closed2.ogg",60173939,4958],["assets/minecraft/sounds/entity/shulker/hurt_closed3.ogg",60178967,4602],["assets/minecraft/sounds/entity/shulker/hurt_closed4.ogg",60183639,4779],["assets/minecraft/sounds/entity/shulker/hurt_closed5.ogg",60188488,4760],["assets/minecraft/sounds/entity/shulker/open1.ogg",60193311,5471],["assets/minecraft/sounds/entity/shulker/open2.ogg",60198845,5110],["assets/minecraft/sounds/entity/shulker/open3.ogg",60204018,5169],["assets/minecraft/sounds/entity/shulker/open4.ogg",60209250,5045],["assets/minecraft/sounds/entity/shulker/open5.ogg",60214358,5239],["assets/minecraft/sounds/entity/shulker/shoot1.ogg",60219661,15040],["assets/minecraft/sounds/entity/shulker/shoot2.ogg",60234765,14269],["assets/minecraft/sounds/entity/shulker/shoot3.ogg",60249098,14203],["assets/minecraft/sounds/entity/shulker/shoot4.ogg",60263365,15748],["assets/minecraft/sounds/entity/shulker_bullet/hit1.ogg",60279182,11384],["assets/minecraft/sounds/entity/shulker_bullet/hit2.ogg",60290635,11186],["assets/minecraft/sounds/entity/shulker_bullet/hit3.ogg",60301890,11880],["assets/minecraft/sounds/entity/shulker_bullet/hit4.ogg",60313839,9074],["assets/minecraft/sounds/entity/snowman/death1.ogg",60322977,10362],["assets/minecraft/sounds/entity/snowman/death2.ogg",60333403,10107],["assets/minecraft/sounds/entity/snowman/death3.ogg",60343574,9110],["assets/minecraft/sounds/entity/snowman/hurt1.ogg",60352747,6628],["assets/minecraft/sounds/entity/snowman/hurt2.ogg",60359438,7087],["assets/minecraft/sounds/entity/snowman/hurt3.ogg",60366588,6335],["assets/minecraft/sounds/entity/squid/ambient1.ogg",60372987,10437],["assets/minecraft/sounds/entity/squid/ambient2.ogg",60383488,9344],["assets/minecraft/sounds/entity/squid/ambient3.ogg",60392896,9839],["assets/minecraft/sounds/entity/squid/ambient4.ogg",60402799,7540],["assets/minecraft/sounds/entity/squid/ambient5.ogg",60410403,10575],["assets/minecraft/sounds/entity/squid/death1.ogg",60421040,13305],["assets/minecraft/sounds/entity/squid/death2.ogg",60434407,13796],["assets/minecraft/sounds/entity/squid/death3.ogg",60448265,11042],["assets/minecraft/sounds/entity/squid/hurt1.ogg",60459368,8234],["assets/minecraft/sounds/entity/squid/hurt2.ogg",60467663,6866],["assets/minecraft/sounds/entity/squid/hurt3.ogg",60474590,6808],["assets/minecraft/sounds/entity/squid/hurt4.ogg",60481459,6514],["assets/minecraft/sounds/entity/squid/squirt1.ogg",60488036,37061],["assets/minecraft/sounds/entity/squid/squirt2.ogg",60525160,41307],["assets/minecraft/sounds/entity/squid/squirt3.ogg",60566530,48085],["assets/minecraft/sounds/entity/witch/ambient1.ogg",60614679,11349],["assets/minecraft/sounds/entity/witch/ambient2.ogg",60626092,10091],["assets/minecraft/sounds/entity/witch/ambient3.ogg",60636247,12280],["assets/minecraft/sounds/entity/witch/ambient4.ogg",60648591,12035],["assets/minecraft/sounds/entity/witch/ambient5.ogg",60660690,6694],["assets/minecraft/sounds/entity/witch/celebrate.ogg",60667449,35826],["assets/minecraft/sounds/entity/witch/death1.ogg",60703337,10591],["assets/minecraft/sounds/entity/witch/death2.ogg",60713990,10038],["assets/minecraft/sounds/entity/witch/death3.ogg",60724090,7754],["assets/minecraft/sounds/entity/witch/drink1.ogg",60731906,6169],["assets/minecraft/sounds/entity/witch/drink2.ogg",60738137,6707],["assets/minecraft/sounds/entity/witch/drink3.ogg",60744906,6060],["assets/minecraft/sounds/entity/witch/drink4.ogg",60751028,6411],["assets/minecraft/sounds/entity/witch/hurt1.ogg",60757500,6433],["assets/minecraft/sounds/entity/witch/hurt2.ogg",60763994,6869],["assets/minecraft/sounds/entity/witch/hurt3.ogg",60770924,6834],["assets/minecraft/sounds/entity/witch/throw1.ogg",60777820,4747],["assets/minecraft/sounds/entity/witch/throw2.ogg",60782629,4652],["assets/minecraft/sounds/entity/witch/throw3.ogg",60787343,5137],["assets/minecraft/sounds/event/raid/raidhorn_01.ogg",60792545,23484],["assets/minecraft/sounds/event/raid/raidhorn_02.ogg",60816094,22430],["assets/minecraft/sounds/event/raid/raidhorn_03.ogg",60838589,20343],["assets/minecraft/sounds/event/raid/raidhorn_04.ogg",60858997,20988],["assets/minecraft/sounds/fire/fire.ogg",60880037,28689],["assets/minecraft/sounds/fire/ignite.ogg",60908780,6418],["assets/minecraft/sounds/fireworks/blast1.ogg",60915257,11071],["assets/minecraft/sounds/fireworks/blast_far1.ogg",60926391,14727],["assets/minecraft/sounds/fireworks/largeblast1.ogg",60941182,17306],["assets/minecraft/sounds/fireworks/largeblast_far1.ogg",60958556,21914],["assets/minecraft/sounds/fireworks/launch1.ogg",60980530,15598],["assets/minecraft/sounds/fireworks/twinkle1.ogg",60996189,14328],["assets/minecraft/sounds/fireworks/twinkle_far1.ogg",61010582,23987],["assets/minecraft/sounds/item/armor/equip_chain1.ogg",61034635,6380],["assets/minecraft/sounds/item/armor/equip_chain2.ogg",61041081,7070],["assets/minecraft/sounds/item/armor/equip_chain3.ogg",61048217,7108],["assets/minecraft/sounds/item/armor/equip_chain4.ogg",61055391,7230],["assets/minecraft/sounds/item/armor/equip_chain5.ogg",61062687,5970],["assets/minecraft/sounds/item/armor/equip_chain6.ogg",61068723,7175],["assets/minecraft/sounds/item/armor/equip_diamond1.ogg",61075966,7591],["assets/minecraft/sounds/item/armor/equip_diamond2.ogg",61083625,7142],["assets/minecraft/sounds/item/armor/equip_diamond3.ogg",61090835,7036],["assets/minecraft/sounds/item/armor/equip_diamond4.ogg",61097939,7190],["assets/minecraft/sounds/item/armor/equip_diamond5.ogg",61105197,6211],["assets/minecraft/sounds/item/armor/equip_diamond6.ogg",61111476,7060],["assets/minecraft/sounds/item/armor/equip_generic1.ogg",61118604,5157],["assets/minecraft/sounds/item/armor/equip_generic2.ogg",61123829,5529],["assets/minecraft/sounds/item/armor/equip_generic3.ogg",61129426,5393],["assets/minecraft/sounds/item/armor/equip_generic4.ogg",61134887,5393],["assets/minecraft/sounds/item/armor/equip_generic5.ogg",61140348,5542],["assets/minecraft/sounds/item/armor/equip_generic6.ogg",61145958,6122],["assets/minecraft/sounds/item/armor/equip_gold1.ogg",61152145,6789],["assets/minecraft/sounds/item/armor/equip_gold2.ogg",61158999,6578],["assets/minecraft/sounds/item/armor/equip_gold3.ogg",61165642,7272],["assets/minecraft/sounds/item/armor/equip_gold4.ogg",61172979,7217],["assets/minecraft/sounds/item/armor/equip_gold5.ogg",61180261,6085],["assets/minecraft/sounds/item/armor/equip_gold6.ogg",61186411,7173],["assets/minecraft/sounds/item/armor/equip_iron1.ogg",61193649,7470],["assets/minecraft/sounds/item/armor/equip_iron2.ogg",61201184,7670],["assets/minecraft/sounds/item/armor/equip_iron3.ogg",61208919,8241],["assets/minecraft/sounds/item/armor/equip_iron4.ogg",61217225,7637],["assets/minecraft/sounds/item/armor/equip_iron5.ogg",61224927,7069],["assets/minecraft/sounds/item/armor/equip_iron6.ogg",61232061,7189],["assets/minecraft/sounds/item/armor/equip_leather1.ogg",61239318,6373],["assets/minecraft/sounds/item/armor/equip_leather2.ogg",61245759,6948],["assets/minecraft/sounds/item/armor/equip_leather3.ogg",61252775,6892],["assets/minecraft/sounds/item/armor/equip_leather4.ogg",61259735,7024],["assets/minecraft/sounds/item/armor/equip_leather5.ogg",61266827,5900],["assets/minecraft/sounds/item/armor/equip_leather6.ogg",61272795,6786],["assets/minecraft/sounds/item/armor/equip_netherite1.ogg",61279651,18827],["assets/minecraft/sounds/item/armor/equip_netherite2.ogg",61298548,19657],["assets/minecraft/sounds/item/armor/equip_netherite3.ogg",61318275,20043],["assets/minecraft/sounds/item/armor/equip_netherite4.ogg",61338388,22796],["assets/minecraft/sounds/item/axe/scrape1.ogg",61361243,29415],["assets/minecraft/sounds/item/axe/scrape2.ogg",61390717,30320],["assets/minecraft/sounds/item/axe/scrape3.ogg",61421096,27993],["assets/minecraft/sounds/item/axe/strip1.ogg",61449147,17928],["assets/minecraft/sounds/item/axe/strip2.ogg",61467133,15821],["assets/minecraft/sounds/item/axe/strip3.ogg",61483012,15856],["assets/minecraft/sounds/item/axe/strip4.ogg",61498926,21218],["assets/minecraft/sounds/item/axe/wax_off1.ogg",61520204,33909],["assets/minecraft/sounds/item/axe/wax_off2.ogg",61554173,33573],["assets/minecraft/sounds/item/axe/wax_off3.ogg",61587806,31723],["assets/minecraft/sounds/item/bonemeal/bonemeal1.ogg",61619595,34376],["assets/minecraft/sounds/item/bonemeal/bonemeal2.ogg",61654037,36702],["assets/minecraft/sounds/item/bonemeal/bonemeal3.ogg",61690805,39162],["assets/minecraft/sounds/item/bonemeal/bonemeal4.ogg",61730033,34385],["assets/minecraft/sounds/item/bonemeal/bonemeal5.ogg",61764484,38428],["assets/minecraft/sounds/item/book/close_put1.ogg",61802975,4702],["assets/minecraft/sounds/item/book/close_put2.ogg",61807740,4981],["assets/minecraft/sounds/item/book/open_flip1.ogg",61812784,6615],["assets/minecraft/sounds/item/book/open_flip2.ogg",61819462,6814],["assets/minecraft/sounds/item/book/open_flip3.ogg",61826339,6289],["assets/minecraft/sounds/item/bottle/drink_honey1.ogg",61832695,15128],["assets/minecraft/sounds/item/bottle/drink_honey2.ogg",61847890,12665],["assets/minecraft/sounds/item/bottle/drink_honey3.ogg",61860622,24582],["assets/minecraft/sounds/item/bottle/empty1.ogg",61885265,9020],["assets/minecraft/sounds/item/bottle/empty2.ogg",61894346,10977],["assets/minecraft/sounds/item/bottle/fill1.ogg",61905383,9133],["assets/minecraft/sounds/item/bottle/fill2.ogg",61914576,9303],["assets/minecraft/sounds/item/bottle/fill3.ogg",61923939,8921],["assets/minecraft/sounds/item/bottle/fill4.ogg",61932920,9331],["assets/minecraft/sounds/item/bottle/fill_dragonbreath1.ogg",61942324,8494],["assets/minecraft/sounds/item/bottle/fill_dragonbreath2.ogg",61950891,6829],["assets/minecraft/sounds/item/bucket/empty1.ogg",61957781,10498],["assets/minecraft/sounds/item/bucket/empty2.ogg",61968340,10277],["assets/minecraft/sounds/item/bucket/empty3.ogg",61978678,9888],["assets/minecraft/sounds/item/bucket/empty_fish1.ogg",61988632,36818],["assets/minecraft/sounds/item/bucket/empty_fish2.ogg",62025516,36653],["assets/minecraft/sounds/item/bucket/empty_fish3.ogg",62062235,44480],["assets/minecraft/sounds/item/bucket/empty_lava1.ogg",62106781,11764],["assets/minecraft/sounds/item/bucket/empty_lava2.ogg",62118611,13443],["assets/minecraft/sounds/item/bucket/empty_lava3.ogg",62132120,11774],["assets/minecraft/sounds/item/bucket/empty_powder_snow1.ogg",62143967,24073],["assets/minecraft/sounds/item/bucket/empty_powder_snow2.ogg",62168113,20658],["assets/minecraft/sounds/item/bucket/fill1.ogg",62188831,10900],["assets/minecraft/sounds/item/bucket/fill2.ogg",62199791,10441],["assets/minecraft/sounds/item/bucket/fill3.ogg",62210292,10844],["assets/minecraft/sounds/item/bucket/fill_axolotl1.ogg",62221204,35912],["assets/minecraft/sounds/item/bucket/fill_axolotl2.ogg",62257184,35529],["assets/minecraft/sounds/item/bucket/fill_axolotl3.ogg",62292781,35020],["assets/minecraft/sounds/item/bucket/fill_fish1.ogg",62327866,29320],["assets/minecraft/sounds/item/bucket/fill_fish2.ogg",62357251,28747],["assets/minecraft/sounds/item/bucket/fill_fish3.ogg",62386063,28667],["assets/minecraft/sounds/item/bucket/fill_lava1.ogg",62414795,9211],["assets/minecraft/sounds/item/bucket/fill_lava2.ogg",62424071,9211],["assets/minecraft/sounds/item/bucket/fill_lava3.ogg",62433347,9278],["assets/minecraft/sounds/item/bucket/fill_powder_snow1.ogg",62442697,27564],["assets/minecraft/sounds/item/bucket/fill_powder_snow2.ogg",62470333,21141],["assets/minecraft/sounds/item/crossbow/loading_end.ogg",62491542,17496],["assets/minecraft/sounds/item/crossbow/loading_middle1.ogg",62509110,35797],["assets/minecraft/sounds/item/crossbow/loading_middle2.ogg",62544979,32825],["assets/minecraft/sounds/item/crossbow/loading_middle3.ogg",62577876,32058],["assets/minecraft/sounds/item/crossbow/loading_middle4.ogg",62610006,32271],["assets/minecraft/sounds/item/crossbow/loading_start.ogg",62642347,29990],["assets/minecraft/sounds/item/crossbow/quick_charge/quick1_1.ogg",62672415,27804],["assets/minecraft/sounds/item/crossbow/quick_charge/quick1_2.ogg",62700297,27056],["assets/minecraft/sounds/item/crossbow/quick_charge/quick1_3.ogg",62727431,27620],["assets/minecraft/sounds/item/crossbow/quick_charge/quick2_1.ogg",62755129,27033],["assets/minecraft/sounds/item/crossbow/quick_charge/quick2_2.ogg",62782240,26034],["assets/minecraft/sounds/item/crossbow/quick_charge/quick2_3.ogg",62808352,26680],["assets/minecraft/sounds/item/crossbow/quick_charge/quick3_1.ogg",62835110,25712],["assets/minecraft/sounds/item/crossbow/quick_charge/quick3_2.ogg",62860900,23901],["assets/minecraft/sounds/item/crossbow/quick_charge/quick3_3.ogg",62884879,25779],["assets/minecraft/sounds/item/crossbow/shoot1.ogg",62910721,15423],["assets/minecraft/sounds/item/crossbow/shoot2.ogg",62926207,16022],["assets/minecraft/sounds/item/crossbow/shoot3.ogg",62942292,16658],["assets/minecraft/sounds/item/dye/dye.ogg",62959005,18736],["assets/minecraft/sounds/item/elytra/elytra_loop.ogg",62977807,132727],["assets/minecraft/sounds/item/hoe/till1.ogg",63110591,5875],["assets/minecraft/sounds/item/hoe/till2.ogg",63116523,6022],["assets/minecraft/sounds/item/hoe/till3.ogg",63122602,5833],["assets/minecraft/sounds/item/hoe/till4.ogg",63128492,6544],["assets/minecraft/sounds/item/honeycomb/wax_on1.ogg",63135101,31516],["assets/minecraft/sounds/item/honeycomb/wax_on2.ogg",63166682,24776],["assets/minecraft/sounds/item/honeycomb/wax_on3.ogg",63191523,29144],["assets/minecraft/sounds/item/ink_sac/ink_sac1.ogg",63220731,18733],["assets/minecraft/sounds/item/ink_sac/ink_sac2.ogg",63239528,18007],["assets/minecraft/sounds/item/ink_sac/ink_sac3.ogg",63257599,16030],["assets/minecraft/sounds/item/plant/crop1.ogg",63273688,17325],["assets/minecraft/sounds/item/plant/crop2.ogg",63291072,21903],["assets/minecraft/sounds/item/plant/crop3.ogg",63313034,18039],["assets/minecraft/sounds/item/plant/crop4.ogg",63331132,20711],["assets/minecraft/sounds/item/plant/crop5.ogg",63351902,22511],["assets/minecraft/sounds/item/plant/crop6.ogg",63374472,22350],["assets/minecraft/sounds/item/plant/netherwart1.ogg",63396887,17275],["assets/minecraft/sounds/item/plant/netherwart2.ogg",63414227,18489],["assets/minecraft/sounds/item/plant/netherwart3.ogg",63432781,18325],["assets/minecraft/sounds/item/plant/netherwart4.ogg",63451171,15043],["assets/minecraft/sounds/item/plant/netherwart5.ogg",63466279,13741],["assets/minecraft/sounds/item/plant/netherwart6.ogg",63480085,16029],["assets/minecraft/sounds/item/shield/block1.ogg",63496175,5951],["assets/minecraft/sounds/item/shield/block2.ogg",63502187,5396],["assets/minecraft/sounds/item/shield/block3.ogg",63507644,5915],["assets/minecraft/sounds/item/shield/block4.ogg",63513620,5656],["assets/minecraft/sounds/item/shield/block5.ogg",63519337,5763],["assets/minecraft/sounds/item/shovel/flatten1.ogg",63525163,6103],["assets/minecraft/sounds/item/shovel/flatten2.ogg",63531329,6290],["assets/minecraft/sounds/item/shovel/flatten3.ogg",63537682,6101],["assets/minecraft/sounds/item/shovel/flatten4.ogg",63543846,6671],["assets/minecraft/sounds/item/spyglass/stop.ogg",63550578,12872],["assets/minecraft/sounds/item/spyglass/use.ogg",63563510,17988],["assets/minecraft/sounds/item/sweet_berries/pick_from_bush1.ogg",63581575,5356],["assets/minecraft/sounds/item/sweet_berries/pick_from_bush2.ogg",63587008,4936],["assets/minecraft/sounds/item/totem/use_totem.ogg",63592007,35952],["assets/minecraft/sounds/item/trident/ground_impact1.ogg",63628029,22063],["assets/minecraft/sounds/item/trident/ground_impact2.ogg",63650162,24837],["assets/minecraft/sounds/item/trident/ground_impact3.ogg",63675069,22058],["assets/minecraft/sounds/item/trident/ground_impact4.ogg",63697197,24996],["assets/minecraft/sounds/item/trident/pierce1.ogg",63722256,14388],["assets/minecraft/sounds/item/trident/pierce2.ogg",63736707,12676],["assets/minecraft/sounds/item/trident/pierce3.ogg",63749446,22245],["assets/minecraft/sounds/item/trident/return1.ogg",63771754,32834],["assets/minecraft/sounds/item/trident/return2.ogg",63804651,33267],["assets/minecraft/sounds/item/trident/return3.ogg",63837981,31350],["assets/minecraft/sounds/item/trident/riptide1.ogg",63869395,32809],["assets/minecraft/sounds/item/trident/riptide2.ogg",63902268,41429],["assets/minecraft/sounds/item/trident/riptide3.ogg",63943761,44730],["assets/minecraft/sounds/item/trident/throw1.ogg",63988553,15479],["assets/minecraft/sounds/item/trident/throw2.ogg",64004094,18685],["assets/minecraft/sounds/item/trident/thunder1.ogg",64022843,105598],["assets/minecraft/sounds/item/trident/thunder2.ogg",64128505,102271],["assets/minecraft/sounds/liquid/heavy_splash.ogg",64230838,83480],["assets/minecraft/sounds/liquid/lava.ogg",64314372,65328],["assets/minecraft/sounds/liquid/lavapop.ogg",64379757,5609],["assets/minecraft/sounds/liquid/splash.ogg",64385422,16702],["assets/minecraft/sounds/liquid/splash2.ogg",64402181,90299],["assets/minecraft/sounds/liquid/swim1.ogg",64492535,9227],["assets/minecraft/sounds/liquid/swim10.ogg",64501818,51067],["assets/minecraft/sounds/liquid/swim11.ogg",64552941,47598],["assets/minecraft/sounds/liquid/swim12.ogg",64600595,36181],["assets/minecraft/sounds/liquid/swim13.ogg",64636832,42722],["assets/minecraft/sounds/liquid/swim14.ogg",64679610,45222],["assets/minecraft/sounds/liquid/swim15.ogg",64724888,48602],["assets/minecraft/sounds/liquid/swim16.ogg",64773546,43310],["assets/minecraft/sounds/liquid/swim17.ogg",64816912,46073],["assets/minecraft/sounds/liquid/swim18.ogg",64863041,50020],["assets/minecraft/sounds/liquid/swim2.ogg",64913116,9540],["assets/minecraft/sounds/liquid/swim3.ogg",64922711,9868],["assets/minecraft/sounds/liquid/swim4.ogg",64932634,7836],["assets/minecraft/sounds/liquid/swim5.ogg",64940525,57135],["assets/minecraft/sounds/liquid/swim6.ogg",64997715,50147],["assets/minecraft/sounds/liquid/swim7.ogg",65047917,53312],["assets/minecraft/sounds/liquid/swim8.ogg",65101284,36550],["assets/minecraft/sounds/liquid/swim9.ogg",65137889,53348],["assets/minecraft/sounds/liquid/water.ogg",65191292,36329],["assets/minecraft/sounds/minecart/base.ogg",65227677,15354],["assets/minecraft/sounds/minecart/inside.ogg",65243089,57426],["assets/minecraft/sounds/minecart/inside_underwater1.ogg",65300585,403730],["assets/minecraft/sounds/minecart/inside_underwater2.ogg",65704385,397361],["assets/minecraft/sounds/minecart/inside_underwater3.ogg",66101816,393346],["assets/minecraft/sounds/mob/axolotl/attack1.ogg",66495224,27414],["assets/minecraft/sounds/mob/axolotl/attack2.ogg",66522700,23050],["assets/minecraft/sounds/mob/axolotl/attack3.ogg",66545812,26590],["assets/minecraft/sounds/mob/axolotl/attack4.ogg",66572464,27488],["assets/minecraft/sounds/mob/axolotl/death1.ogg",66600013,20746],["assets/minecraft/sounds/mob/axolotl/death2.ogg",66620820,23129],["assets/minecraft/sounds/mob/axolotl/hurt1.ogg",66644009,19379],["assets/minecraft/sounds/mob/axolotl/hurt2.ogg",66663448,23643],["assets/minecraft/sounds/mob/axolotl/hurt3.ogg",66687151,16772],["assets/minecraft/sounds/mob/axolotl/hurt4.ogg",66703983,20184],["assets/minecraft/sounds/mob/axolotl/idle1.ogg",66724227,20284],["assets/minecraft/sounds/mob/axolotl/idle2.ogg",66744571,29370],["assets/minecraft/sounds/mob/axolotl/idle3.ogg",66774001,23411],["assets/minecraft/sounds/mob/axolotl/idle4.ogg",66797472,29539],["assets/minecraft/sounds/mob/axolotl/idle5.ogg",66827071,24572],["assets/minecraft/sounds/mob/axolotl/idle_air1.ogg",66851707,23291],["assets/minecraft/sounds/mob/axolotl/idle_air2.ogg",66875062,19181],["assets/minecraft/sounds/mob/axolotl/idle_air3.ogg",66894307,19640],["assets/minecraft/sounds/mob/axolotl/idle_air4.ogg",66914011,24657],["assets/minecraft/sounds/mob/axolotl/idle_air5.ogg",66938732,23333],["assets/minecraft/sounds/mob/bat/death.ogg",66962121,8726],["assets/minecraft/sounds/mob/bat/hurt1.ogg",66970903,4878],["assets/minecraft/sounds/mob/bat/hurt2.ogg",66975837,5530],["assets/minecraft/sounds/mob/bat/hurt3.ogg",66981423,5249],["assets/minecraft/sounds/mob/bat/hurt4.ogg",66986728,5410],["assets/minecraft/sounds/mob/bat/idle1.ogg",66992194,5708],["assets/minecraft/sounds/mob/bat/idle2.ogg",66997958,4767],["assets/minecraft/sounds/mob/bat/idle3.ogg",67002781,4777],["assets/minecraft/sounds/mob/bat/idle4.ogg",67007614,5274],["assets/minecraft/sounds/mob/bat/loop.ogg",67012943,16510],["assets/minecraft/sounds/mob/bat/takeoff.ogg",67029511,8821],["assets/minecraft/sounds/mob/bee/aggressive1.ogg",67038394,117813],["assets/minecraft/sounds/mob/bee/aggressive2.ogg",67156269,153120],["assets/minecraft/sounds/mob/bee/aggressive3.ogg",67309451,155943],["assets/minecraft/sounds/mob/bee/death1.ogg",67465451,42684],["assets/minecraft/sounds/mob/bee/death2.ogg",67508192,33134],["assets/minecraft/sounds/mob/bee/hurt1.ogg",67541382,27682],["assets/minecraft/sounds/mob/bee/hurt2.ogg",67569120,26266],["assets/minecraft/sounds/mob/bee/hurt3.ogg",67595442,26222],["assets/minecraft/sounds/mob/bee/loop1.ogg",67621720,149030],["assets/minecraft/sounds/mob/bee/loop2.ogg",67770806,109270],["assets/minecraft/sounds/mob/bee/loop3.ogg",67880132,169418],["assets/minecraft/sounds/mob/bee/loop4.ogg",68049606,168138],["assets/minecraft/sounds/mob/bee/loop5.ogg",68217800,135880],["assets/minecraft/sounds/mob/bee/pollinate1.ogg",68353741,23044],["assets/minecraft/sounds/mob/bee/pollinate2.ogg",68376846,25585],["assets/minecraft/sounds/mob/bee/pollinate3.ogg",68402492,21488],["assets/minecraft/sounds/mob/bee/pollinate4.ogg",68424041,26508],["assets/minecraft/sounds/mob/bee/sting.ogg",68450605,21567],["assets/minecraft/sounds/mob/blaze/breathe1.ogg",68472233,22308],["assets/minecraft/sounds/mob/blaze/breathe2.ogg",68494602,22547],["assets/minecraft/sounds/mob/blaze/breathe3.ogg",68517210,21883],["assets/minecraft/sounds/mob/blaze/breathe4.ogg",68539154,22054],["assets/minecraft/sounds/mob/blaze/death.ogg",68561266,30155],["assets/minecraft/sounds/mob/blaze/hit1.ogg",68591478,7189],["assets/minecraft/sounds/mob/blaze/hit2.ogg",68598724,7356],["assets/minecraft/sounds/mob/blaze/hit3.ogg",68606137,7229],["assets/minecraft/sounds/mob/blaze/hit4.ogg",68613423,7383],["assets/minecraft/sounds/mob/cat/beg1.ogg",68620861,28751],["assets/minecraft/sounds/mob/cat/beg2.ogg",68649667,22714],["assets/minecraft/sounds/mob/cat/beg3.ogg",68672436,28604],["assets/minecraft/sounds/mob/cat/eat1.ogg",68701095,20890],["assets/minecraft/sounds/mob/cat/eat2.ogg",68722040,25356],["assets/minecraft/sounds/mob/cat/hiss1.ogg",68747452,34535],["assets/minecraft/sounds/mob/cat/hiss2.ogg",68782043,32637],["assets/minecraft/sounds/mob/cat/hiss3.ogg",68814736,30263],["assets/minecraft/sounds/mob/cat/hitt1.ogg",68845055,15890],["assets/minecraft/sounds/mob/cat/hitt2.ogg",68861001,20371],["assets/minecraft/sounds/mob/cat/hitt3.ogg",68881428,14801],["assets/minecraft/sounds/mob/cat/meow1.ogg",68896285,20642],["assets/minecraft/sounds/mob/cat/meow2.ogg",68916983,20212],["assets/minecraft/sounds/mob/cat/meow3.ogg",68937251,20995],["assets/minecraft/sounds/mob/cat/meow4.ogg",68958302,19971],["assets/minecraft/sounds/mob/cat/ocelot/death1.ogg",68978337,24124],["assets/minecraft/sounds/mob/cat/ocelot/death2.ogg",69002525,27403],["assets/minecraft/sounds/mob/cat/ocelot/death3.ogg",69029992,24638],["assets/minecraft/sounds/mob/cat/ocelot/idle1.ogg",69054693,16851],["assets/minecraft/sounds/mob/cat/ocelot/idle2.ogg",69071607,15533],["assets/minecraft/sounds/mob/cat/ocelot/idle3.ogg",69087203,13863],["assets/minecraft/sounds/mob/cat/ocelot/idle4.ogg",69101129,15794],["assets/minecraft/sounds/mob/cat/purr1.ogg",69116979,73875],["assets/minecraft/sounds/mob/cat/purr2.ogg",69190910,75484],["assets/minecraft/sounds/mob/cat/purr3.ogg",69266450,92888],["assets/minecraft/sounds/mob/cat/purreow1.ogg",69359397,28399],["assets/minecraft/sounds/mob/cat/purreow2.ogg",69387855,29297],["assets/minecraft/sounds/mob/cat/stray/idle1.ogg",69417214,15640],["assets/minecraft/sounds/mob/cat/stray/idle2.ogg",69432916,22401],["assets/minecraft/sounds/mob/cat/stray/idle3.ogg",69455379,25857],["assets/minecraft/sounds/mob/cat/stray/idle4.ogg",69481298,14782],["assets/minecraft/sounds/mob/chicken/hurt1.ogg",69496140,7740],["assets/minecraft/sounds/mob/chicken/hurt2.ogg",69503940,6177],["assets/minecraft/sounds/mob/chicken/plop.ogg",69510176,4680],["assets/minecraft/sounds/mob/chicken/say1.ogg",69514915,7956],["assets/minecraft/sounds/mob/chicken/say2.ogg",69522930,9476],["assets/minecraft/sounds/mob/chicken/say3.ogg",69532465,7080],["assets/minecraft/sounds/mob/chicken/step1.ogg",69539605,3702],["assets/minecraft/sounds/mob/chicken/step2.ogg",69543367,3838],["assets/minecraft/sounds/mob/cow/hurt1.ogg",69547261,7302],["assets/minecraft/sounds/mob/cow/hurt2.ogg",69554619,8430],["assets/minecraft/sounds/mob/cow/hurt3.ogg",69563105,8934],["assets/minecraft/sounds/mob/cow/say1.ogg",69572094,9714],["assets/minecraft/sounds/mob/cow/say2.ogg",69581863,13553],["assets/minecraft/sounds/mob/cow/say3.ogg",69595471,13330],["assets/minecraft/sounds/mob/cow/say4.ogg",69608856,12300],["assets/minecraft/sounds/mob/cow/step1.ogg",69621212,7411],["assets/minecraft/sounds/mob/cow/step2.ogg",69628679,7885],["assets/minecraft/sounds/mob/cow/step3.ogg",69636620,7923],["assets/minecraft/sounds/mob/cow/step4.ogg",69644599,7394],["assets/minecraft/sounds/mob/creeper/death.ogg",69652053,13005],["assets/minecraft/sounds/mob/creeper/say1.ogg",69665117,6647],["assets/minecraft/sounds/mob/creeper/say2.ogg",69671823,6768],["assets/minecraft/sounds/mob/creeper/say3.ogg",69678650,6787],["assets/minecraft/sounds/mob/creeper/say4.ogg",69685496,7111],["assets/minecraft/sounds/mob/dolphin/attack1.ogg",69692669,24351],["assets/minecraft/sounds/mob/dolphin/attack2.ogg",69717082,18738],["assets/minecraft/sounds/mob/dolphin/attack3.ogg",69735882,17098],["assets/minecraft/sounds/mob/dolphin/blowhole1.ogg",69753044,16687],["assets/minecraft/sounds/mob/dolphin/blowhole2.ogg",69769795,16631],["assets/minecraft/sounds/mob/dolphin/death1.ogg",69786487,29473],["assets/minecraft/sounds/mob/dolphin/death2.ogg",69816021,40485],["assets/minecraft/sounds/mob/dolphin/eat1.ogg",69856565,24196],["assets/minecraft/sounds/mob/dolphin/eat2.ogg",69880820,23215],["assets/minecraft/sounds/mob/dolphin/eat3.ogg",69904094,21822],["assets/minecraft/sounds/mob/dolphin/hurt1.ogg",69925976,19400],["assets/minecraft/sounds/mob/dolphin/hurt2.ogg",69945436,17044],["assets/minecraft/sounds/mob/dolphin/hurt3.ogg",69962540,19163],["assets/minecraft/sounds/mob/dolphin/idle1.ogg",69981763,9690],["assets/minecraft/sounds/mob/dolphin/idle2.ogg",69991513,14572],["assets/minecraft/sounds/mob/dolphin/idle3.ogg",70006145,22333],["assets/minecraft/sounds/mob/dolphin/idle4.ogg",70028538,21671],["assets/minecraft/sounds/mob/dolphin/idle5.ogg",70050269,13617],["assets/minecraft/sounds/mob/dolphin/idle6.ogg",70063946,26700],["assets/minecraft/sounds/mob/dolphin/idle_water1.ogg",70090712,30374],["assets/minecraft/sounds/mob/dolphin/idle_water10.ogg",70121153,66321],["assets/minecraft/sounds/mob/dolphin/idle_water2.ogg",70187540,45806],["assets/minecraft/sounds/mob/dolphin/idle_water3.ogg",70233412,39608],["assets/minecraft/sounds/mob/dolphin/idle_water4.ogg",70273086,74928],["assets/minecraft/sounds/mob/dolphin/idle_water5.ogg",70348080,55803],["assets/minecraft/sounds/mob/dolphin/idle_water6.ogg",70403949,36533],["assets/minecraft/sounds/mob/dolphin/idle_water7.ogg",70440548,17473],["assets/minecraft/sounds/mob/dolphin/idle_water8.ogg",70458087,13873],["assets/minecraft/sounds/mob/dolphin/idle_water9.ogg",70472026,38428],["assets/minecraft/sounds/mob/dolphin/jump1.ogg",70510514,46897],["assets/minecraft/sounds/mob/dolphin/jump2.ogg",70557471,45896],["assets/minecraft/sounds/mob/dolphin/jump3.ogg",70603427,52504],["assets/minecraft/sounds/mob/dolphin/play1.ogg",70655991,17064],["assets/minecraft/sounds/mob/dolphin/play2.ogg",70673115,28749],["assets/minecraft/sounds/mob/dolphin/splash1.ogg",70701926,44679],["assets/minecraft/sounds/mob/dolphin/splash2.ogg",70746667,44087],["assets/minecraft/sounds/mob/dolphin/splash3.ogg",70790816,70180],["assets/minecraft/sounds/mob/dolphin/swim1.ogg",70861056,44452],["assets/minecraft/sounds/mob/dolphin/swim2.ogg",70905568,48853],["assets/minecraft/sounds/mob/dolphin/swim3.ogg",70954481,32739],["assets/minecraft/sounds/mob/dolphin/swim4.ogg",70987280,29740],["assets/minecraft/sounds/mob/drowned/convert1.ogg",71017083,53644],["assets/minecraft/sounds/mob/drowned/convert2.ogg",71070790,42808],["assets/minecraft/sounds/mob/drowned/convert3.ogg",71113661,41306],["assets/minecraft/sounds/mob/drowned/death1.ogg",71155028,34616],["assets/minecraft/sounds/mob/drowned/death2.ogg",71189705,38169],["assets/minecraft/sounds/mob/drowned/hurt1.ogg",71227934,21367],["assets/minecraft/sounds/mob/drowned/hurt2.ogg",71249361,15544],["assets/minecraft/sounds/mob/drowned/hurt3.ogg",71264965,21258],["assets/minecraft/sounds/mob/drowned/idle1.ogg",71286283,61603],["assets/minecraft/sounds/mob/drowned/idle2.ogg",71347946,36258],["assets/minecraft/sounds/mob/drowned/idle3.ogg",71384264,58757],["assets/minecraft/sounds/mob/drowned/idle4.ogg",71443081,74311],["assets/minecraft/sounds/mob/drowned/idle5.ogg",71517452,52011],["assets/minecraft/sounds/mob/drowned/step1.ogg",71569523,33354],["assets/minecraft/sounds/mob/drowned/step2.ogg",71602937,29466],["assets/minecraft/sounds/mob/drowned/step3.ogg",71632463,29106],["assets/minecraft/sounds/mob/drowned/step4.ogg",71661629,30166],["assets/minecraft/sounds/mob/drowned/step5.ogg",71691855,41214],["assets/minecraft/sounds/mob/drowned/water/death1.ogg",71733136,36109],["assets/minecraft/sounds/mob/drowned/water/death2.ogg",71769312,40499],["assets/minecraft/sounds/mob/drowned/water/hurt1.ogg",71809877,27371],["assets/minecraft/sounds/mob/drowned/water/hurt2.ogg",71837314,18112],["assets/minecraft/sounds/mob/drowned/water/hurt3.ogg",71855492,21670],["assets/minecraft/sounds/mob/drowned/water/idle1.ogg",71877228,36970],["assets/minecraft/sounds/mob/drowned/water/idle2.ogg",71914264,50523],["assets/minecraft/sounds/mob/drowned/water/idle3.ogg",71964853,57346],["assets/minecraft/sounds/mob/drowned/water/idle4.ogg",72022265,67654],["assets/minecraft/sounds/mob/enderdragon/end.ogg",72089981,257102],["assets/minecraft/sounds/mob/enderdragon/growl1.ogg",72347148,26384],["assets/minecraft/sounds/mob/enderdragon/growl2.ogg",72373597,27101],["assets/minecraft/sounds/mob/enderdragon/growl3.ogg",72400763,27102],["assets/minecraft/sounds/mob/enderdragon/growl4.ogg",72427930,25574],["assets/minecraft/sounds/mob/enderdragon/hit1.ogg",72453567,11056],["assets/minecraft/sounds/mob/enderdragon/hit2.ogg",72464686,10880],["assets/minecraft/sounds/mob/enderdragon/hit3.ogg",72475629,11158],["assets/minecraft/sounds/mob/enderdragon/hit4.ogg",72486850,10812],["assets/minecraft/sounds/mob/enderdragon/wings1.ogg",72497727,10617],["assets/minecraft/sounds/mob/enderdragon/wings2.ogg",72508409,10481],["assets/minecraft/sounds/mob/enderdragon/wings3.ogg",72518955,10373],["assets/minecraft/sounds/mob/enderdragon/wings4.ogg",72529393,11702],["assets/minecraft/sounds/mob/enderdragon/wings5.ogg",72541160,11659],["assets/minecraft/sounds/mob/enderdragon/wings6.ogg",72552884,11150],["assets/minecraft/sounds/mob/endermen/death.ogg",72564095,16232],["assets/minecraft/sounds/mob/endermen/hit1.ogg",72580387,6883],["assets/minecraft/sounds/mob/endermen/hit2.ogg",72587330,6491],["assets/minecraft/sounds/mob/endermen/hit3.ogg",72593881,6564],["assets/minecraft/sounds/mob/endermen/hit4.ogg",72600505,5573],["assets/minecraft/sounds/mob/endermen/idle1.ogg",72606139,6793],["assets/minecraft/sounds/mob/endermen/idle2.ogg",72612993,8236],["assets/minecraft/sounds/mob/endermen/idle3.ogg",72621290,10073],["assets/minecraft/sounds/mob/endermen/idle4.ogg",72631424,11208],["assets/minecraft/sounds/mob/endermen/idle5.ogg",72642693,9108],["assets/minecraft/sounds/mob/endermen/portal.ogg",72651863,10010],["assets/minecraft/sounds/mob/endermen/portal2.ogg",72661936,7442],["assets/minecraft/sounds/mob/endermen/scream1.ogg",72669441,11231],["assets/minecraft/sounds/mob/endermen/scream2.ogg",72680735,11020],["assets/minecraft/sounds/mob/endermen/scream3.ogg",72691818,9843],["assets/minecraft/sounds/mob/endermen/scream4.ogg",72701724,10411],["assets/minecraft/sounds/mob/endermen/stare.ogg",72712196,127738],["assets/minecraft/sounds/mob/evocation_illager/cast1.ogg",72840004,20383],["assets/minecraft/sounds/mob/evocation_illager/cast2.ogg",72860457,17180],["assets/minecraft/sounds/mob/evocation_illager/celebrate.ogg",72877711,24223],["assets/minecraft/sounds/mob/evocation_illager/death1.ogg",72902005,7428],["assets/minecraft/sounds/mob/evocation_illager/death2.ogg",72909504,8336],["assets/minecraft/sounds/mob/evocation_illager/fangs.ogg",72917910,25652],["assets/minecraft/sounds/mob/evocation_illager/hurt1.ogg",72943632,5286],["assets/minecraft/sounds/mob/evocation_illager/hurt2.ogg",72948988,5264],["assets/minecraft/sounds/mob/evocation_illager/idle1.ogg",72954322,9105],["assets/minecraft/sounds/mob/evocation_illager/idle2.ogg",72963497,6601],["assets/minecraft/sounds/mob/evocation_illager/idle3.ogg",72970168,11726],["assets/minecraft/sounds/mob/evocation_illager/idle4.ogg",72981964,13518],["assets/minecraft/sounds/mob/evocation_illager/prepare_attack1.ogg",72995562,95577],["assets/minecraft/sounds/mob/evocation_illager/prepare_attack2.ogg",73091219,75594],["assets/minecraft/sounds/mob/evocation_illager/prepare_summon.ogg",73166892,32474],["assets/minecraft/sounds/mob/evocation_illager/prepare_wololo.ogg",73199445,21496],["assets/minecraft/sounds/mob/fox/aggro1.ogg",73220998,22620],["assets/minecraft/sounds/mob/fox/aggro2.ogg",73243675,21844],["assets/minecraft/sounds/mob/fox/aggro3.ogg",73265576,25036],["assets/minecraft/sounds/mob/fox/aggro4.ogg",73290669,23986],["assets/minecraft/sounds/mob/fox/aggro5.ogg",73314712,17133],["assets/minecraft/sounds/mob/fox/aggro6.ogg",73331902,28813],["assets/minecraft/sounds/mob/fox/aggro7.ogg",73360772,15504],["assets/minecraft/sounds/mob/fox/bite1.ogg",73376332,12182],["assets/minecraft/sounds/mob/fox/bite2.ogg",73388570,11016],["assets/minecraft/sounds/mob/fox/bite3.ogg",73399642,12143],["assets/minecraft/sounds/mob/fox/death1.ogg",73411842,13465],["assets/minecraft/sounds/mob/fox/death2.ogg",73425364,16058],["assets/minecraft/sounds/mob/fox/eat1.ogg",73441477,13830],["assets/minecraft/sounds/mob/fox/eat2.ogg",73455362,15147],["assets/minecraft/sounds/mob/fox/eat3.ogg",73470564,15390],["assets/minecraft/sounds/mob/fox/hurt1.ogg",73486010,10757],["assets/minecraft/sounds/mob/fox/hurt2.ogg",73496823,10759],["assets/minecraft/sounds/mob/fox/hurt3.ogg",73507638,9030],["assets/minecraft/sounds/mob/fox/hurt4.ogg",73516724,8989],["assets/minecraft/sounds/mob/fox/idle1.ogg",73525769,11312],["assets/minecraft/sounds/mob/fox/idle2.ogg",73537137,10743],["assets/minecraft/sounds/mob/fox/idle3.ogg",73547936,12774],["assets/minecraft/sounds/mob/fox/idle4.ogg",73560766,14705],["assets/minecraft/sounds/mob/fox/idle5.ogg",73575527,16031],["assets/minecraft/sounds/mob/fox/idle6.ogg",73591614,28197],["assets/minecraft/sounds/mob/fox/screech1.ogg",73619870,31424],["assets/minecraft/sounds/mob/fox/screech2.ogg",73651353,29568],["assets/minecraft/sounds/mob/fox/screech3.ogg",73680980,37124],["assets/minecraft/sounds/mob/fox/screech4.ogg",73718163,40696],["assets/minecraft/sounds/mob/fox/sleep1.ogg",73758916,34706],["assets/minecraft/sounds/mob/fox/sleep2.ogg",73793679,23596],["assets/minecraft/sounds/mob/fox/sleep3.ogg",73817332,36516],["assets/minecraft/sounds/mob/fox/sleep4.ogg",73853905,41799],["assets/minecraft/sounds/mob/fox/sleep5.ogg",73895761,29247],["assets/minecraft/sounds/mob/fox/sniff1.ogg",73925065,22166],["assets/minecraft/sounds/mob/fox/sniff2.ogg",73947288,24237],["assets/minecraft/sounds/mob/fox/sniff3.ogg",73971582,17024],["assets/minecraft/sounds/mob/fox/sniff4.ogg",73988663,16451],["assets/minecraft/sounds/mob/fox/spit1.ogg",74005170,12788],["assets/minecraft/sounds/mob/fox/spit2.ogg",74018014,12051],["assets/minecraft/sounds/mob/fox/spit3.ogg",74030121,11216],["assets/minecraft/sounds/mob/ghast/affectionate_scream.ogg",74041409,9367],["assets/minecraft/sounds/mob/ghast/charge.ogg",74050835,13415],["assets/minecraft/sounds/mob/ghast/death.ogg",74064308,26853],["assets/minecraft/sounds/mob/ghast/fireball4.ogg",74091223,8535],["assets/minecraft/sounds/mob/ghast/moan1.ogg",74099816,7986],["assets/minecraft/sounds/mob/ghast/moan2.ogg",74107860,8909],["assets/minecraft/sounds/mob/ghast/moan3.ogg",74116827,8925],["assets/minecraft/sounds/mob/ghast/moan4.ogg",74125810,9393],["assets/minecraft/sounds/mob/ghast/moan5.ogg",74135261,14107],["assets/minecraft/sounds/mob/ghast/moan6.ogg",74149426,18305],["assets/minecraft/sounds/mob/ghast/moan7.ogg",74167789,9222],["assets/minecraft/sounds/mob/ghast/scream1.ogg",74177071,10828],["assets/minecraft/sounds/mob/ghast/scream2.ogg",74187959,11455],["assets/minecraft/sounds/mob/ghast/scream3.ogg",74199474,9399],["assets/minecraft/sounds/mob/ghast/scream4.ogg",74208933,12220],["assets/minecraft/sounds/mob/ghast/scream5.ogg",74221213,11650],["assets/minecraft/sounds/mob/goat/death1.ogg",74232921,35908],["assets/minecraft/sounds/mob/goat/death2.ogg",74268887,29432],["assets/minecraft/sounds/mob/goat/death3.ogg",74298377,37572],["assets/minecraft/sounds/mob/goat/death4.ogg",74336007,40553],["assets/minecraft/sounds/mob/goat/death5.ogg",74376618,28662],["assets/minecraft/sounds/mob/goat/eat1.ogg",74405336,38912],["assets/minecraft/sounds/mob/goat/eat2.ogg",74444304,32688],["assets/minecraft/sounds/mob/goat/eat3.ogg",74477048,26049],["assets/minecraft/sounds/mob/goat/hurt1.ogg",74503154,21118],["assets/minecraft/sounds/mob/goat/hurt2.ogg",74524329,23103],["assets/minecraft/sounds/mob/goat/hurt3.ogg",74547489,23797],["assets/minecraft/sounds/mob/goat/hurt4.ogg",74571343,28739],["assets/minecraft/sounds/mob/goat/idle1.ogg",74600139,25076],["assets/minecraft/sounds/mob/goat/idle2.ogg",74625272,25325],["assets/minecraft/sounds/mob/goat/idle3.ogg",74650654,30286],["assets/minecraft/sounds/mob/goat/idle4.ogg",74680997,40613],["assets/minecraft/sounds/mob/goat/idle5.ogg",74721667,41727],["assets/minecraft/sounds/mob/goat/idle6.ogg",74763451,28793],["assets/minecraft/sounds/mob/goat/idle7.ogg",74792301,37277],["assets/minecraft/sounds/mob/goat/idle8.ogg",74829635,43503],["assets/minecraft/sounds/mob/goat/impact1.ogg",74873197,19350],["assets/minecraft/sounds/mob/goat/impact2.ogg",74892606,17307],["assets/minecraft/sounds/mob/goat/impact3.ogg",74909972,20493],["assets/minecraft/sounds/mob/goat/jump1.ogg",74930522,21114],["assets/minecraft/sounds/mob/goat/jump2.ogg",74951693,20126],["assets/minecraft/sounds/mob/goat/pre_ram1.ogg",74971879,36124],["assets/minecraft/sounds/mob/goat/pre_ram2.ogg",75008063,33461],["assets/minecraft/sounds/mob/goat/pre_ram3.ogg",75041584,21660],["assets/minecraft/sounds/mob/goat/pre_ram4.ogg",75063304,34807],["assets/minecraft/sounds/mob/goat/scream1.ogg",75098170,47763],["assets/minecraft/sounds/mob/goat/scream2.ogg",75145992,46254],["assets/minecraft/sounds/mob/goat/scream3.ogg",75192305,36154],["assets/minecraft/sounds/mob/goat/scream4.ogg",75228518,28881],["assets/minecraft/sounds/mob/goat/scream5.ogg",75257458,54167],["assets/minecraft/sounds/mob/goat/scream6.ogg",75311684,48566],["assets/minecraft/sounds/mob/goat/scream7.ogg",75360309,51105],["assets/minecraft/sounds/mob/goat/scream8.ogg",75411473,28824],["assets/minecraft/sounds/mob/goat/scream9.ogg",75440356,25876],["assets/minecraft/sounds/mob/goat/screaming_death1.ogg",75466300,46219],["assets/minecraft/sounds/mob/goat/screaming_death2.ogg",75512587,40999],["assets/minecraft/sounds/mob/goat/screaming_death3.ogg",75553654,60750],["assets/minecraft/sounds/mob/goat/screaming_hurt1.ogg",75614471,22199],["assets/minecraft/sounds/mob/goat/screaming_hurt2.ogg",75636737,31150],["assets/minecraft/sounds/mob/goat/screaming_hurt3.ogg",75667954,26349],["assets/minecraft/sounds/mob/goat/screaming_milk1.ogg",75694370,21457],["assets/minecraft/sounds/mob/goat/screaming_milk2.ogg",75715894,28372],["assets/minecraft/sounds/mob/goat/screaming_milk3.ogg",75744333,24686],["assets/minecraft/sounds/mob/goat/screaming_milk4.ogg",75769086,35616],["assets/minecraft/sounds/mob/goat/screaming_milk5.ogg",75804769,41945],["assets/minecraft/sounds/mob/goat/screaming_pre_ram1.ogg",75846784,44137],["assets/minecraft/sounds/mob/goat/screaming_pre_ram2.ogg",75890991,54922],["assets/minecraft/sounds/mob/goat/screaming_pre_ram3.ogg",75945983,32676],["assets/minecraft/sounds/mob/goat/screaming_pre_ram4.ogg",75978729,37411],["assets/minecraft/sounds/mob/goat/screaming_pre_ram5.ogg",76016210,23425],["assets/minecraft/sounds/mob/goat/step1.ogg",76039692,16756],["assets/minecraft/sounds/mob/goat/step2.ogg",76056505,16222],["assets/minecraft/sounds/mob/goat/step3.ogg",76072784,13964],["assets/minecraft/sounds/mob/goat/step4.ogg",76086805,12860],["assets/minecraft/sounds/mob/goat/step5.ogg",76099722,17440],["assets/minecraft/sounds/mob/goat/step6.ogg",76117219,16399],["assets/minecraft/sounds/mob/guardian/attack_loop.ogg",76133685,20633],["assets/minecraft/sounds/mob/guardian/curse.ogg",76154379,45792],["assets/minecraft/sounds/mob/guardian/elder_death.ogg",76200238,19980],["assets/minecraft/sounds/mob/guardian/elder_hit1.ogg",76220284,8461],["assets/minecraft/sounds/mob/guardian/elder_hit2.ogg",76228811,8392],["assets/minecraft/sounds/mob/guardian/elder_hit3.ogg",76237269,8631],["assets/minecraft/sounds/mob/guardian/elder_hit4.ogg",76245966,8680],["assets/minecraft/sounds/mob/guardian/elder_idle1.ogg",76254713,17095],["assets/minecraft/sounds/mob/guardian/elder_idle2.ogg",76271875,17437],["assets/minecraft/sounds/mob/guardian/elder_idle3.ogg",76289379,14673],["assets/minecraft/sounds/mob/guardian/elder_idle4.ogg",76304119,18822],["assets/minecraft/sounds/mob/guardian/flop1.ogg",76323002,7422],["assets/minecraft/sounds/mob/guardian/flop2.ogg",76330485,7355],["assets/minecraft/sounds/mob/guardian/flop3.ogg",76337901,6994],["assets/minecraft/sounds/mob/guardian/flop4.ogg",76344956,7371],["assets/minecraft/sounds/mob/guardian/guardian_death.ogg",76352397,15820],["assets/minecraft/sounds/mob/guardian/guardian_hit1.ogg",76368286,9257],["assets/minecraft/sounds/mob/guardian/guardian_hit2.ogg",76377612,9111],["assets/minecraft/sounds/mob/guardian/guardian_hit3.ogg",76386792,9363],["assets/minecraft/sounds/mob/guardian/guardian_hit4.ogg",76396224,9216],["assets/minecraft/sounds/mob/guardian/land_death.ogg",76405506,11255],["assets/minecraft/sounds/mob/guardian/land_hit1.ogg",76416826,12031],["assets/minecraft/sounds/mob/guardian/land_hit2.ogg",76428922,11089],["assets/minecraft/sounds/mob/guardian/land_hit3.ogg",76440076,11980],["assets/minecraft/sounds/mob/guardian/land_hit4.ogg",76452121,11180],["assets/minecraft/sounds/mob/guardian/land_idle1.ogg",76463367,6727],["assets/minecraft/sounds/mob/guardian/land_idle2.ogg",76470160,5579],["assets/minecraft/sounds/mob/guardian/land_idle3.ogg",76475805,6802],["assets/minecraft/sounds/mob/guardian/land_idle4.ogg",76482673,5687],["assets/minecraft/sounds/mob/hoglin/angry1.ogg",76488420,32797],["assets/minecraft/sounds/mob/hoglin/angry2.ogg",76521277,40296],["assets/minecraft/sounds/mob/hoglin/angry3.ogg",76561633,25369],["assets/minecraft/sounds/mob/hoglin/angry4.ogg",76587062,31859],["assets/minecraft/sounds/mob/hoglin/angry5.ogg",76618981,37607],["assets/minecraft/sounds/mob/hoglin/angry6.ogg",76656648,22845],["assets/minecraft/sounds/mob/hoglin/attack1.ogg",76679554,18936],["assets/minecraft/sounds/mob/hoglin/attack2.ogg",76698551,30984],["assets/minecraft/sounds/mob/hoglin/converted1.ogg",76729599,50494],["assets/minecraft/sounds/mob/hoglin/converted2.ogg",76780157,52778],["assets/minecraft/sounds/mob/hoglin/death1.ogg",76832995,42660],["assets/minecraft/sounds/mob/hoglin/death2.ogg",76875715,38982],["assets/minecraft/sounds/mob/hoglin/death3.ogg",76914757,49013],["assets/minecraft/sounds/mob/hoglin/hurt1.ogg",76963829,30961],["assets/minecraft/sounds/mob/hoglin/hurt2.ogg",76994849,25003],["assets/minecraft/sounds/mob/hoglin/hurt3.ogg",77019911,23826],["assets/minecraft/sounds/mob/hoglin/hurt4.ogg",77043796,28386],["assets/minecraft/sounds/mob/hoglin/idle1.ogg",77072241,16958],["assets/minecraft/sounds/mob/hoglin/idle10.ogg",77089259,17076],["assets/minecraft/sounds/mob/hoglin/idle11.ogg",77106395,16497],["assets/minecraft/sounds/mob/hoglin/idle2.ogg",77122951,14467],["assets/minecraft/sounds/mob/hoglin/idle3.ogg",77137477,16514],["assets/minecraft/sounds/mob/hoglin/idle4.ogg",77154050,16567],["assets/minecraft/sounds/mob/hoglin/idle5.ogg",77170676,28391],["assets/minecraft/sounds/mob/hoglin/idle6.ogg",77199126,32709],["assets/minecraft/sounds/mob/hoglin/idle7.ogg",77231894,19959],["assets/minecraft/sounds/mob/hoglin/idle8.ogg",77251912,22217],["assets/minecraft/sounds/mob/hoglin/idle9.ogg",77274188,19079],["assets/minecraft/sounds/mob/hoglin/retreat1.ogg",77293329,47906],["assets/minecraft/sounds/mob/hoglin/retreat2.ogg",77341297,37231],["assets/minecraft/sounds/mob/hoglin/retreat3.ogg",77378590,37907],["assets/minecraft/sounds/mob/hoglin/step1.ogg",77416556,25811],["assets/minecraft/sounds/mob/hoglin/step2.ogg",77442426,24298],["assets/minecraft/sounds/mob/hoglin/step3.ogg",77466783,21673],["assets/minecraft/sounds/mob/hoglin/step4.ogg",77488515,19068],["assets/minecraft/sounds/mob/hoglin/step5.ogg",77507642,24654],["assets/minecraft/sounds/mob/hoglin/step6.ogg",77532355,27792],["assets/minecraft/sounds/mob/horse/angry1.ogg",77560206,10409],["assets/minecraft/sounds/mob/horse/armor.ogg",77570673,15195],["assets/minecraft/sounds/mob/horse/breathe1.ogg",77585929,21884],["assets/minecraft/sounds/mob/horse/breathe2.ogg",77607874,19985],["assets/minecraft/sounds/mob/horse/breathe3.ogg",77627920,13441],["assets/minecraft/sounds/mob/horse/death.ogg",77641419,15184],["assets/minecraft/sounds/mob/horse/donkey/angry1.ogg",77656669,12515],["assets/minecraft/sounds/mob/horse/donkey/angry2.ogg",77669250,11133],["assets/minecraft/sounds/mob/horse/donkey/death.ogg",77680448,13955],["assets/minecraft/sounds/mob/horse/donkey/hit1.ogg",77694467,6952],["assets/minecraft/sounds/mob/horse/donkey/hit2.ogg",77701483,5948],["assets/minecraft/sounds/mob/horse/donkey/hit3.ogg",77707495,7500],["assets/minecraft/sounds/mob/horse/donkey/idle1.ogg",77715060,6269],["assets/minecraft/sounds/mob/horse/donkey/idle2.ogg",77721394,6299],["assets/minecraft/sounds/mob/horse/donkey/idle3.ogg",77727758,11079],["assets/minecraft/sounds/mob/horse/gallop1.ogg",77738897,8070],["assets/minecraft/sounds/mob/horse/gallop2.ogg",77747027,8360],["assets/minecraft/sounds/mob/horse/gallop3.ogg",77755447,7660],["assets/minecraft/sounds/mob/horse/gallop4.ogg",77763167,8320],["assets/minecraft/sounds/mob/horse/hit1.ogg",77771544,6014],["assets/minecraft/sounds/mob/horse/hit2.ogg",77777615,5924],["assets/minecraft/sounds/mob/horse/hit3.ogg",77783596,6227],["assets/minecraft/sounds/mob/horse/hit4.ogg",77789880,7133],["assets/minecraft/sounds/mob/horse/idle1.ogg",77797071,9846],["assets/minecraft/sounds/mob/horse/idle2.ogg",77806975,8699],["assets/minecraft/sounds/mob/horse/idle3.ogg",77815732,11142],["assets/minecraft/sounds/mob/horse/jump.ogg",77826931,7501],["assets/minecraft/sounds/mob/horse/land.ogg",77834489,9513],["assets/minecraft/sounds/mob/horse/leather.ogg",77844062,11577],["assets/minecraft/sounds/mob/horse/skeleton/death.ogg",77855706,19775],["assets/minecraft/sounds/mob/horse/skeleton/hit1.ogg",77875547,7647],["assets/minecraft/sounds/mob/horse/skeleton/hit2.ogg",77883260,7232],["assets/minecraft/sounds/mob/horse/skeleton/hit3.ogg",77890558,8687],["assets/minecraft/sounds/mob/horse/skeleton/hit4.ogg",77899311,8143],["assets/minecraft/sounds/mob/horse/skeleton/idle1.ogg",77907521,13016],["assets/minecraft/sounds/mob/horse/skeleton/idle2.ogg",77920604,9173],["assets/minecraft/sounds/mob/horse/skeleton/idle3.ogg",77929844,12129],["assets/minecraft/sounds/mob/horse/skeleton/water/gallop1.ogg",77942048,22494],["assets/minecraft/sounds/mob/horse/skeleton/water/gallop2.ogg",77964617,23592],["assets/minecraft/sounds/mob/horse/skeleton/water/gallop3.ogg",77988284,21719],["assets/minecraft/sounds/mob/horse/skeleton/water/gallop4.ogg",78010078,24196],["assets/minecraft/sounds/mob/horse/skeleton/water/idle1.ogg",78034347,40770],["assets/minecraft/sounds/mob/horse/skeleton/water/idle2.ogg",78075190,35951],["assets/minecraft/sounds/mob/horse/skeleton/water/idle3.ogg",78111214,45710],["assets/minecraft/sounds/mob/horse/skeleton/water/idle4.ogg",78156997,27394],["assets/minecraft/sounds/mob/horse/skeleton/water/idle5.ogg",78184464,33990],["assets/minecraft/sounds/mob/horse/skeleton/water/jump.ogg",78218526,22876],["assets/minecraft/sounds/mob/horse/skeleton/water/soft1.ogg",78241475,16765],["assets/minecraft/sounds/mob/horse/skeleton/water/soft2.ogg",78258313,15948],["assets/minecraft/sounds/mob/horse/skeleton/water/soft3.ogg",78274334,14193],["assets/minecraft/sounds/mob/horse/skeleton/water/soft4.ogg",78288600,15914],["assets/minecraft/sounds/mob/horse/skeleton/water/soft5.ogg",78304587,16697],["assets/minecraft/sounds/mob/horse/skeleton/water/soft6.ogg",78321357,15423],["assets/minecraft/sounds/mob/horse/soft1.ogg",78336838,6417],["assets/minecraft/sounds/mob/horse/soft2.ogg",78343313,6254],["assets/minecraft/sounds/mob/horse/soft3.ogg",78349625,6128],["assets/minecraft/sounds/mob/horse/soft4.ogg",78355811,7224],["assets/minecraft/sounds/mob/horse/soft5.ogg",78363093,7127],["assets/minecraft/sounds/mob/horse/soft6.ogg",78370278,6970],["assets/minecraft/sounds/mob/horse/wood1.ogg",78377306,8190],["assets/minecraft/sounds/mob/horse/wood2.ogg",78385554,7988],["assets/minecraft/sounds/mob/horse/wood3.ogg",78393600,6995],["assets/minecraft/sounds/mob/horse/wood4.ogg",78400653,6706],["assets/minecraft/sounds/mob/horse/wood5.ogg",78407417,7930],["assets/minecraft/sounds/mob/horse/wood6.ogg",78415405,8074],["assets/minecraft/sounds/mob/horse/zombie/death.ogg",78423544,23103],["assets/minecraft/sounds/mob/horse/zombie/hit1.ogg",78446711,8800],["assets/minecraft/sounds/mob/horse/zombie/hit2.ogg",78455575,6894],["assets/minecraft/sounds/mob/horse/zombie/hit3.ogg",78462533,7043],["assets/minecraft/sounds/mob/horse/zombie/hit4.ogg",78469640,8030],["assets/minecraft/sounds/mob/horse/zombie/idle1.ogg",78477735,13283],["assets/minecraft/sounds/mob/horse/zombie/idle2.ogg",78491083,13333],["assets/minecraft/sounds/mob/horse/zombie/idle3.ogg",78504481,12120],["assets/minecraft/sounds/mob/husk/convert1.ogg",78516661,53352],["assets/minecraft/sounds/mob/husk/convert2.ogg",78570073,55074],["assets/minecraft/sounds/mob/husk/death1.ogg",78625205,11994],["assets/minecraft/sounds/mob/husk/death2.ogg",78637257,14011],["assets/minecraft/sounds/mob/husk/hurt1.ogg",78651325,9935],["assets/minecraft/sounds/mob/husk/hurt2.ogg",78661317,10766],["assets/minecraft/sounds/mob/husk/idle1.ogg",78672140,15380],["assets/minecraft/sounds/mob/husk/idle2.ogg",78687577,19709],["assets/minecraft/sounds/mob/husk/idle3.ogg",78707343,21392],["assets/minecraft/sounds/mob/husk/step1.ogg",78728792,9073],["assets/minecraft/sounds/mob/husk/step2.ogg",78737922,9248],["assets/minecraft/sounds/mob/husk/step3.ogg",78747227,7752],["assets/minecraft/sounds/mob/husk/step4.ogg",78755036,9398],["assets/minecraft/sounds/mob/husk/step5.ogg",78764491,8791],["assets/minecraft/sounds/mob/illusion_illager/death1.ogg",78773352,12664],["assets/minecraft/sounds/mob/illusion_illager/death2.ogg",78786086,8140],["assets/minecraft/sounds/mob/illusion_illager/hurt1.ogg",78794295,5797],["assets/minecraft/sounds/mob/illusion_illager/hurt2.ogg",78800161,6477],["assets/minecraft/sounds/mob/illusion_illager/hurt3.ogg",78806707,5502],["assets/minecraft/sounds/mob/illusion_illager/idle1.ogg",78812278,10281],["assets/minecraft/sounds/mob/illusion_illager/idle2.ogg",78822628,7856],["assets/minecraft/sounds/mob/illusion_illager/idle3.ogg",78830553,8398],["assets/minecraft/sounds/mob/illusion_illager/idle4.ogg",78839020,11130],["assets/minecraft/sounds/mob/illusion_illager/mirror_move1.ogg",78850226,21588],["assets/minecraft/sounds/mob/illusion_illager/mirror_move2.ogg",78871890,29202],["assets/minecraft/sounds/mob/illusion_illager/prepare_blind.ogg",78901169,21564],["assets/minecraft/sounds/mob/illusion_illager/prepare_mirror.ogg",78922811,26409],["assets/minecraft/sounds/mob/irongolem/damage1.ogg",78949284,25132],["assets/minecraft/sounds/mob/irongolem/damage2.ogg",78974480,34503],["assets/minecraft/sounds/mob/irongolem/death.ogg",79009045,17766],["assets/minecraft/sounds/mob/irongolem/hit1.ogg",79026872,9479],["assets/minecraft/sounds/mob/irongolem/hit2.ogg",79036412,9140],["assets/minecraft/sounds/mob/irongolem/hit3.ogg",79045613,8947],["assets/minecraft/sounds/mob/irongolem/hit4.ogg",79054621,8686],["assets/minecraft/sounds/mob/irongolem/repair.ogg",79063370,27346],["assets/minecraft/sounds/mob/irongolem/throw.ogg",79090778,5316],["assets/minecraft/sounds/mob/irongolem/walk1.ogg",79096156,7064],["assets/minecraft/sounds/mob/irongolem/walk2.ogg",79103282,6945],["assets/minecraft/sounds/mob/irongolem/walk3.ogg",79110289,6883],["assets/minecraft/sounds/mob/irongolem/walk4.ogg",79117234,7021],["assets/minecraft/sounds/mob/llama/angry1.ogg",79124314,22707],["assets/minecraft/sounds/mob/llama/death1.ogg",79147080,8712],["assets/minecraft/sounds/mob/llama/death2.ogg",79155851,10071],["assets/minecraft/sounds/mob/llama/eat1.ogg",79165979,6546],["assets/minecraft/sounds/mob/llama/eat2.ogg",79172582,6950],["assets/minecraft/sounds/mob/llama/eat3.ogg",79179589,6407],["assets/minecraft/sounds/mob/llama/hurt1.ogg",79186054,16720],["assets/minecraft/sounds/mob/llama/hurt2.ogg",79202832,11844],["assets/minecraft/sounds/mob/llama/hurt3.ogg",79214734,15435],["assets/minecraft/sounds/mob/llama/idle1.ogg",79230227,8060],["assets/minecraft/sounds/mob/llama/idle2.ogg",79238345,13184],["assets/minecraft/sounds/mob/llama/idle3.ogg",79251587,6825],["assets/minecraft/sounds/mob/llama/idle4.ogg",79258470,6403],["assets/minecraft/sounds/mob/llama/idle5.ogg",79264931,13475],["assets/minecraft/sounds/mob/llama/spit1.ogg",79278464,7436],["assets/minecraft/sounds/mob/llama/spit2.ogg",79285958,6876],["assets/minecraft/sounds/mob/llama/step1.ogg",79292892,5802],["assets/minecraft/sounds/mob/llama/step2.ogg",79298752,5632],["assets/minecraft/sounds/mob/llama/step3.ogg",79304442,5313],["assets/minecraft/sounds/mob/llama/step4.ogg",79309813,5585],["assets/minecraft/sounds/mob/llama/step5.ogg",79315456,5701],["assets/minecraft/sounds/mob/llama/swag.ogg",79321214,8476],["assets/minecraft/sounds/mob/magmacube/big1.ogg",79329751,10917],["assets/minecraft/sounds/mob/magmacube/big2.ogg",79340729,7931],["assets/minecraft/sounds/mob/magmacube/big3.ogg",79348721,9436],["assets/minecraft/sounds/mob/magmacube/big4.ogg",79358218,9871],["assets/minecraft/sounds/mob/magmacube/jump1.ogg",79368151,12540],["assets/minecraft/sounds/mob/magmacube/jump2.ogg",79380753,12973],["assets/minecraft/sounds/mob/magmacube/jump3.ogg",79393788,12258],["assets/minecraft/sounds/mob/magmacube/jump4.ogg",79406108,12902],["assets/minecraft/sounds/mob/magmacube/small1.ogg",79419073,6269],["assets/minecraft/sounds/mob/magmacube/small2.ogg",79425405,5518],["assets/minecraft/sounds/mob/magmacube/small3.ogg",79430986,5314],["assets/minecraft/sounds/mob/magmacube/small4.ogg",79436363,5387],["assets/minecraft/sounds/mob/magmacube/small5.ogg",79441813,4826],["assets/minecraft/sounds/mob/mooshroom/convert1.ogg",79446704,57088],["assets/minecraft/sounds/mob/mooshroom/convert2.ogg",79503857,53249],["assets/minecraft/sounds/mob/mooshroom/eat1.ogg",79557167,14871],["assets/minecraft/sounds/mob/mooshroom/eat2.ogg",79572099,17828],["assets/minecraft/sounds/mob/mooshroom/eat3.ogg",79589988,13611],["assets/minecraft/sounds/mob/mooshroom/eat4.ogg",79603660,19656],["assets/minecraft/sounds/mob/mooshroom/milk1.ogg",79623378,13932],["assets/minecraft/sounds/mob/mooshroom/milk2.ogg",79637372,16629],["assets/minecraft/sounds/mob/mooshroom/milk3.ogg",79654063,12510],["assets/minecraft/sounds/mob/panda/aggressive/aggressive1.ogg",79666648,27558],["assets/minecraft/sounds/mob/panda/aggressive/aggressive2.ogg",79694281,23044],["assets/minecraft/sounds/mob/panda/aggressive/aggressive3.ogg",79717400,25267],["assets/minecraft/sounds/mob/panda/aggressive/aggressive4.ogg",79742742,27397],["assets/minecraft/sounds/mob/panda/bite1.ogg",79770197,16525],["assets/minecraft/sounds/mob/panda/bite2.ogg",79786780,13526],["assets/minecraft/sounds/mob/panda/bite3.ogg",79800364,16634],["assets/minecraft/sounds/mob/panda/cant_breed1.ogg",79817062,14014],["assets/minecraft/sounds/mob/panda/cant_breed2.ogg",79831140,12393],["assets/minecraft/sounds/mob/panda/cant_breed3.ogg",79843597,12930],["assets/minecraft/sounds/mob/panda/cant_breed4.ogg",79856591,17381],["assets/minecraft/sounds/mob/panda/cant_breed5.ogg",79874036,18264],["assets/minecraft/sounds/mob/panda/death1.ogg",79892359,21456],["assets/minecraft/sounds/mob/panda/death2.ogg",79913874,27098],["assets/minecraft/sounds/mob/panda/death3.ogg",79941031,23914],["assets/minecraft/sounds/mob/panda/death4.ogg",79965004,23290],["assets/minecraft/sounds/mob/panda/eat1.ogg",79988351,21122],["assets/minecraft/sounds/mob/panda/eat10.ogg",80009531,14803],["assets/minecraft/sounds/mob/panda/eat11.ogg",80024392,15818],["assets/minecraft/sounds/mob/panda/eat12.ogg",80040268,16186],["assets/minecraft/sounds/mob/panda/eat2.ogg",80056511,19144],["assets/minecraft/sounds/mob/panda/eat3.ogg",80075712,18863],["assets/minecraft/sounds/mob/panda/eat4.ogg",80094632,13364],["assets/minecraft/sounds/mob/panda/eat5.ogg",80108053,10361],["assets/minecraft/sounds/mob/panda/eat6.ogg",80118471,16185],["assets/minecraft/sounds/mob/panda/eat7.ogg",80134713,15397],["assets/minecraft/sounds/mob/panda/eat8.ogg",80150167,17121],["assets/minecraft/sounds/mob/panda/eat9.ogg",80167345,13146],["assets/minecraft/sounds/mob/panda/hurt1.ogg",80180549,16271],["assets/minecraft/sounds/mob/panda/hurt2.ogg",80196878,16822],["assets/minecraft/sounds/mob/panda/hurt3.ogg",80213758,15603],["assets/minecraft/sounds/mob/panda/hurt4.ogg",80229419,17937],["assets/minecraft/sounds/mob/panda/hurt5.ogg",80247414,13972],["assets/minecraft/sounds/mob/panda/hurt6.ogg",80261444,15945],["assets/minecraft/sounds/mob/panda/idle1.ogg",80277447,10319],["assets/minecraft/sounds/mob/panda/idle2.ogg",80287824,19521],["assets/minecraft/sounds/mob/panda/idle3.ogg",80307403,13001],["assets/minecraft/sounds/mob/panda/idle4.ogg",80320462,19150],["assets/minecraft/sounds/mob/panda/nosebreath1.ogg",80339676,13703],["assets/minecraft/sounds/mob/panda/nosebreath2.ogg",80353443,17186],["assets/minecraft/sounds/mob/panda/nosebreath3.ogg",80370693,15603],["assets/minecraft/sounds/mob/panda/pant1.ogg",80386354,17589],["assets/minecraft/sounds/mob/panda/pant2.ogg",80404001,18468],["assets/minecraft/sounds/mob/panda/pre_sneeze.ogg",80422532,14685],["assets/minecraft/sounds/mob/panda/sneeze1.ogg",80437277,13775],["assets/minecraft/sounds/mob/panda/sneeze2.ogg",80451112,15455],["assets/minecraft/sounds/mob/panda/sneeze3.ogg",80466627,19351],["assets/minecraft/sounds/mob/panda/step1.ogg",80486036,11607],["assets/minecraft/sounds/mob/panda/step2.ogg",80497701,12308],["assets/minecraft/sounds/mob/panda/step3.ogg",80510067,11193],["assets/minecraft/sounds/mob/panda/step4.ogg",80521318,11326],["assets/minecraft/sounds/mob/panda/step5.ogg",80532702,14001],["assets/minecraft/sounds/mob/panda/worried/worried1.ogg",80546772,23208],["assets/minecraft/sounds/mob/panda/worried/worried2.ogg",80570049,28403],["assets/minecraft/sounds/mob/panda/worried/worried3.ogg",80598521,32530],["assets/minecraft/sounds/mob/panda/worried/worried4.ogg",80631120,18222],["assets/minecraft/sounds/mob/panda/worried/worried5.ogg",80649411,23757],["assets/minecraft/sounds/mob/panda/worried/worried6.ogg",80673237,25377],["assets/minecraft/sounds/mob/parrot/death1.ogg",80698674,5768],["assets/minecraft/sounds/mob/parrot/death2.ogg",80704502,6391],["assets/minecraft/sounds/mob/parrot/death3.ogg",80710953,6987],["assets/minecraft/sounds/mob/parrot/death4.ogg",80718000,6884],["assets/minecraft/sounds/mob/parrot/eat1.ogg",80724942,6152],["assets/minecraft/sounds/mob/parrot/eat2.ogg",80731152,6198],["assets/minecraft/sounds/mob/parrot/eat3.ogg",80737408,6323],["assets/minecraft/sounds/mob/parrot/fly1.ogg",80743789,8156],["assets/minecraft/sounds/mob/parrot/fly2.ogg",80752003,8634],["assets/minecraft/sounds/mob/parrot/fly3.ogg",80760695,8746],["assets/minecraft/sounds/mob/parrot/fly4.ogg",80769499,8700],["assets/minecraft/sounds/mob/parrot/fly5.ogg",80778257,20923],["assets/minecraft/sounds/mob/parrot/fly6.ogg",80799238,16862],["assets/minecraft/sounds/mob/parrot/fly7.ogg",80816158,18701],["assets/minecraft/sounds/mob/parrot/fly8.ogg",80834917,18582],["assets/minecraft/sounds/mob/parrot/hurt1.ogg",80853558,4903],["assets/minecraft/sounds/mob/parrot/hurt2.ogg",80858520,5032],["assets/minecraft/sounds/mob/parrot/idle1.ogg",80863611,4770],["assets/minecraft/sounds/mob/parrot/idle2.ogg",80868440,4962],["assets/minecraft/sounds/mob/parrot/idle3.ogg",80873461,4782],["assets/minecraft/sounds/mob/parrot/idle4.ogg",80878302,5855],["assets/minecraft/sounds/mob/parrot/idle5.ogg",80884216,5082],["assets/minecraft/sounds/mob/parrot/idle6.ogg",80889357,5950],["assets/minecraft/sounds/mob/parrot/step1.ogg",80895366,3806],["assets/minecraft/sounds/mob/parrot/step2.ogg",80899231,3916],["assets/minecraft/sounds/mob/parrot/step3.ogg",80903206,4044],["assets/minecraft/sounds/mob/parrot/step4.ogg",80907309,4071],["assets/minecraft/sounds/mob/parrot/step5.ogg",80911439,4120],["assets/minecraft/sounds/mob/phantom/bite1.ogg",80915619,23374],["assets/minecraft/sounds/mob/phantom/bite2.ogg",80939053,36078],["assets/minecraft/sounds/mob/phantom/death1.ogg",80975192,48893],["assets/minecraft/sounds/mob/phantom/death2.ogg",81024146,34900],["assets/minecraft/sounds/mob/phantom/death3.ogg",81059107,35245],["assets/minecraft/sounds/mob/phantom/flap1.ogg",81094412,23438],["assets/minecraft/sounds/mob/phantom/flap2.ogg",81117910,27247],["assets/minecraft/sounds/mob/phantom/flap3.ogg",81145217,23964],["assets/minecraft/sounds/mob/phantom/flap4.ogg",81169241,21587],["assets/minecraft/sounds/mob/phantom/flap5.ogg",81190888,21876],["assets/minecraft/sounds/mob/phantom/flap6.ogg",81212824,22450],["assets/minecraft/sounds/mob/phantom/hurt1.ogg",81235334,14617],["assets/minecraft/sounds/mob/phantom/hurt2.ogg",81250011,16819],["assets/minecraft/sounds/mob/phantom/hurt3.ogg",81266890,16092],["assets/minecraft/sounds/mob/phantom/idle1.ogg",81283042,24899],["assets/minecraft/sounds/mob/phantom/idle2.ogg",81308001,25476],["assets/minecraft/sounds/mob/phantom/idle3.ogg",81333537,31338],["assets/minecraft/sounds/mob/phantom/idle4.ogg",81364935,29872],["assets/minecraft/sounds/mob/phantom/idle5.ogg",81394867,38527],["assets/minecraft/sounds/mob/phantom/swoop1.ogg",81433455,74453],["assets/minecraft/sounds/mob/phantom/swoop2.ogg",81507969,85150],["assets/minecraft/sounds/mob/phantom/swoop3.ogg",81593180,86100],["assets/minecraft/sounds/mob/phantom/swoop4.ogg",81679341,85802],["assets/minecraft/sounds/mob/pig/death.ogg",81765199,13694],["assets/minecraft/sounds/mob/pig/say1.ogg",81778948,5645],["assets/minecraft/sounds/mob/pig/say2.ogg",81784648,6798],["assets/minecraft/sounds/mob/pig/say3.ogg",81791501,5602],["assets/minecraft/sounds/mob/pig/step1.ogg",81797159,5285],["assets/minecraft/sounds/mob/pig/step2.ogg",81802500,4508],["assets/minecraft/sounds/mob/pig/step3.ogg",81807064,4722],["assets/minecraft/sounds/mob/pig/step4.ogg",81811842,4483],["assets/minecraft/sounds/mob/pig/step5.ogg",81816381,5493],["assets/minecraft/sounds/mob/piglin/admire1.ogg",81821935,26576],["assets/minecraft/sounds/mob/piglin/admire2.ogg",81848572,25441],["assets/minecraft/sounds/mob/piglin/angry1.ogg",81874073,26947],["assets/minecraft/sounds/mob/piglin/angry2.ogg",81901080,47885],["assets/minecraft/sounds/mob/piglin/angry3.ogg",81949025,34231],["assets/minecraft/sounds/mob/piglin/angry4.ogg",81983316,27813],["assets/minecraft/sounds/mob/piglin/celebrate1.ogg",82011193,38407],["assets/minecraft/sounds/mob/piglin/celebrate2.ogg",82049664,34794],["assets/minecraft/sounds/mob/piglin/celebrate3.ogg",82084522,32983],["assets/minecraft/sounds/mob/piglin/celebrate4.ogg",82117569,33761],["assets/minecraft/sounds/mob/piglin/converted1.ogg",82151394,76093],["assets/minecraft/sounds/mob/piglin/converted2.ogg",82227551,55334],["assets/minecraft/sounds/mob/piglin/death1.ogg",82282945,36294],["assets/minecraft/sounds/mob/piglin/death2.ogg",82319299,36722],["assets/minecraft/sounds/mob/piglin/death3.ogg",82356081,34847],["assets/minecraft/sounds/mob/piglin/death4.ogg",82390988,32517],["assets/minecraft/sounds/mob/piglin/hurt1.ogg",82423564,28349],["assets/minecraft/sounds/mob/piglin/hurt2.ogg",82451972,17185],["assets/minecraft/sounds/mob/piglin/hurt3.ogg",82469216,23057],["assets/minecraft/sounds/mob/piglin/idle1.ogg",82492332,29747],["assets/minecraft/sounds/mob/piglin/idle2.ogg",82522138,19975],["assets/minecraft/sounds/mob/piglin/idle3.ogg",82542172,25366],["assets/minecraft/sounds/mob/piglin/idle4.ogg",82567597,31912],["assets/minecraft/sounds/mob/piglin/idle5.ogg",82599568,26993],["assets/minecraft/sounds/mob/piglin/jealous1.ogg",82626623,19534],["assets/minecraft/sounds/mob/piglin/jealous2.ogg",82646219,25551],["assets/minecraft/sounds/mob/piglin/jealous3.ogg",82671832,17719],["assets/minecraft/sounds/mob/piglin/jealous4.ogg",82689613,25085],["assets/minecraft/sounds/mob/piglin/jealous5.ogg",82714760,19264],["assets/minecraft/sounds/mob/piglin/retreat1.ogg",82734086,29468],["assets/minecraft/sounds/mob/piglin/retreat2.ogg",82763616,34121],["assets/minecraft/sounds/mob/piglin/retreat3.ogg",82797799,33639],["assets/minecraft/sounds/mob/piglin/retreat4.ogg",82831500,37178],["assets/minecraft/sounds/mob/piglin/step1.ogg",82868737,15851],["assets/minecraft/sounds/mob/piglin/step2.ogg",82884647,18010],["assets/minecraft/sounds/mob/piglin/step3.ogg",82902716,16427],["assets/minecraft/sounds/mob/piglin/step4.ogg",82919202,15951],["assets/minecraft/sounds/mob/piglin/step5.ogg",82935212,16716],["assets/minecraft/sounds/mob/piglin_brute/angry1.ogg",82951994,45001],["assets/minecraft/sounds/mob/piglin_brute/angry2.ogg",82997061,48330],["assets/minecraft/sounds/mob/piglin_brute/angry3.ogg",83045457,40526],["assets/minecraft/sounds/mob/piglin_brute/angry4.ogg",83086049,31589],["assets/minecraft/sounds/mob/piglin_brute/angry5.ogg",83117704,32562],["assets/minecraft/sounds/mob/piglin_brute/death1.ogg",83150332,48014],["assets/minecraft/sounds/mob/piglin_brute/death2.ogg",83198412,41189],["assets/minecraft/sounds/mob/piglin_brute/death3.ogg",83239667,40999],["assets/minecraft/sounds/mob/piglin_brute/hurt1.ogg",83280731,29606],["assets/minecraft/sounds/mob/piglin_brute/hurt2.ogg",83310402,18075],["assets/minecraft/sounds/mob/piglin_brute/hurt3.ogg",83328542,24047],["assets/minecraft/sounds/mob/piglin_brute/hurt4.ogg",83352654,27722],["assets/minecraft/sounds/mob/piglin_brute/idle1.ogg",83380441,25834],["assets/minecraft/sounds/mob/piglin_brute/idle2.ogg",83406340,28246],["assets/minecraft/sounds/mob/piglin_brute/idle3.ogg",83434651,31008],["assets/minecraft/sounds/mob/piglin_brute/idle4.ogg",83465724,27097],["assets/minecraft/sounds/mob/piglin_brute/idle5.ogg",83492886,28961],["assets/minecraft/sounds/mob/piglin_brute/idle6.ogg",83521912,34146],["assets/minecraft/sounds/mob/piglin_brute/idle7.ogg",83556123,40594],["assets/minecraft/sounds/mob/piglin_brute/idle8.ogg",83596782,39066],["assets/minecraft/sounds/mob/piglin_brute/idle9.ogg",83635913,37006],["assets/minecraft/sounds/mob/piglin_brute/step1.ogg",83672984,16683],["assets/minecraft/sounds/mob/piglin_brute/step2.ogg",83689732,18987],["assets/minecraft/sounds/mob/piglin_brute/step3.ogg",83708784,16876],["assets/minecraft/sounds/mob/piglin_brute/step4.ogg",83725725,16563],["assets/minecraft/sounds/mob/piglin_brute/step5.ogg",83742353,16847],["assets/minecraft/sounds/mob/pillager/celebrate1.ogg",83759266,39023],["assets/minecraft/sounds/mob/pillager/celebrate2.ogg",83798355,35075],["assets/minecraft/sounds/mob/pillager/celebrate3.ogg",83833496,40638],["assets/minecraft/sounds/mob/pillager/celebrate4.ogg",83874200,34503],["assets/minecraft/sounds/mob/pillager/death1.ogg",83908765,28882],["assets/minecraft/sounds/mob/pillager/death2.ogg",83937709,24070],["assets/minecraft/sounds/mob/pillager/horn_celebrate.ogg",83961849,52046],["assets/minecraft/sounds/mob/pillager/hurt1.ogg",84013956,23266],["assets/minecraft/sounds/mob/pillager/hurt2.ogg",84037283,23492],["assets/minecraft/sounds/mob/pillager/hurt3.ogg",84060836,22001],["assets/minecraft/sounds/mob/pillager/idle1.ogg",84082898,33096],["assets/minecraft/sounds/mob/pillager/idle2.ogg",84116055,21884],["assets/minecraft/sounds/mob/pillager/idle3.ogg",84138000,22642],["assets/minecraft/sounds/mob/pillager/idle4.ogg",84160703,32224],["assets/minecraft/sounds/mob/polarbear/death1.ogg",84192990,15304],["assets/minecraft/sounds/mob/polarbear/death2.ogg",84208357,13211],["assets/minecraft/sounds/mob/polarbear/death3.ogg",84221631,12329],["assets/minecraft/sounds/mob/polarbear/hurt1.ogg",84234022,8789],["assets/minecraft/sounds/mob/polarbear/hurt2.ogg",84242873,7596],["assets/minecraft/sounds/mob/polarbear/hurt3.ogg",84250531,10483],["assets/minecraft/sounds/mob/polarbear/hurt4.ogg",84261076,8936],["assets/minecraft/sounds/mob/polarbear/idle1.ogg",84270074,16030],["assets/minecraft/sounds/mob/polarbear/idle2.ogg",84286166,18689],["assets/minecraft/sounds/mob/polarbear/idle3.ogg",84304917,11289],["assets/minecraft/sounds/mob/polarbear/idle4.ogg",84316268,16419],["assets/minecraft/sounds/mob/polarbear/step1.ogg",84332749,7127],["assets/minecraft/sounds/mob/polarbear/step2.ogg",84339938,7428],["assets/minecraft/sounds/mob/polarbear/step3.ogg",84347428,6208],["assets/minecraft/sounds/mob/polarbear/step4.ogg",84353698,7358],["assets/minecraft/sounds/mob/polarbear/warning1.ogg",84361121,10122],["assets/minecraft/sounds/mob/polarbear/warning2.ogg",84371308,11975],["assets/minecraft/sounds/mob/polarbear/warning3.ogg",84383348,10677],["assets/minecraft/sounds/mob/polarbear_baby/idle1.ogg",84394092,16030],["assets/minecraft/sounds/mob/polarbear_baby/idle2.ogg",84410189,18689],["assets/minecraft/sounds/mob/polarbear_baby/idle3.ogg",84428945,17665],["assets/minecraft/sounds/mob/polarbear_baby/idle4.ogg",84446677,11289],["assets/minecraft/sounds/mob/rabbit/bunnymurder.ogg",84458031,7018],["assets/minecraft/sounds/mob/rabbit/hop1.ogg",84465107,5938],["assets/minecraft/sounds/mob/rabbit/hop2.ogg",84471103,6993],["assets/minecraft/sounds/mob/rabbit/hop3.ogg",84478154,6597],["assets/minecraft/sounds/mob/rabbit/hop4.ogg",84484809,5811],["assets/minecraft/sounds/mob/rabbit/hurt1.ogg",84490679,6750],["assets/minecraft/sounds/mob/rabbit/hurt2.ogg",84497488,5988],["assets/minecraft/sounds/mob/rabbit/hurt3.ogg",84503535,6389],["assets/minecraft/sounds/mob/rabbit/hurt4.ogg",84509983,6650],["assets/minecraft/sounds/mob/rabbit/idle1.ogg",84516692,5806],["assets/minecraft/sounds/mob/rabbit/idle2.ogg",84522557,6988],["assets/minecraft/sounds/mob/rabbit/idle3.ogg",84529604,5840],["assets/minecraft/sounds/mob/rabbit/idle4.ogg",84535503,8691],["assets/minecraft/sounds/mob/ravager/bite1.ogg",84544254,19907],["assets/minecraft/sounds/mob/ravager/bite2.ogg",84564221,28153],["assets/minecraft/sounds/mob/ravager/bite3.ogg",84592434,20921],["assets/minecraft/sounds/mob/ravager/celebrate1.ogg",84613420,35175],["assets/minecraft/sounds/mob/ravager/celebrate2.ogg",84648660,58978],["assets/minecraft/sounds/mob/ravager/death1.ogg",84707699,36851],["assets/minecraft/sounds/mob/ravager/death2.ogg",84744611,32132],["assets/minecraft/sounds/mob/ravager/death3.ogg",84776804,37365],["assets/minecraft/sounds/mob/ravager/hurt1.ogg",84814229,26398],["assets/minecraft/sounds/mob/ravager/hurt2.ogg",84840687,24356],["assets/minecraft/sounds/mob/ravager/hurt3.ogg",84865103,22610],["assets/minecraft/sounds/mob/ravager/hurt4.ogg",84887773,23172],["assets/minecraft/sounds/mob/ravager/idle1.ogg",84911005,32297],["assets/minecraft/sounds/mob/ravager/idle2.ogg",84943362,37237],["assets/minecraft/sounds/mob/ravager/idle3.ogg",84980659,30599],["assets/minecraft/sounds/mob/ravager/idle4.ogg",85011318,24809],["assets/minecraft/sounds/mob/ravager/idle5.ogg",85036187,32481],["assets/minecraft/sounds/mob/ravager/idle6.ogg",85068728,42940],["assets/minecraft/sounds/mob/ravager/idle7.ogg",85111728,40204],["assets/minecraft/sounds/mob/ravager/idle8.ogg",85151992,22332],["assets/minecraft/sounds/mob/ravager/roar1.ogg",85174384,43069],["assets/minecraft/sounds/mob/ravager/roar2.ogg",85217513,46932],["assets/minecraft/sounds/mob/ravager/roar3.ogg",85264505,44998],["assets/minecraft/sounds/mob/ravager/roar4.ogg",85309563,43159],["assets/minecraft/sounds/mob/ravager/step1.ogg",85352782,20571],["assets/minecraft/sounds/mob/ravager/step2.ogg",85373413,35934],["assets/minecraft/sounds/mob/ravager/step3.ogg",85409407,23796],["assets/minecraft/sounds/mob/ravager/step4.ogg",85433263,31456],["assets/minecraft/sounds/mob/ravager/step5.ogg",85464779,32316],["assets/minecraft/sounds/mob/ravager/stun1.ogg",85497155,36266],["assets/minecraft/sounds/mob/ravager/stun2.ogg",85533481,31532],["assets/minecraft/sounds/mob/ravager/stun3.ogg",85565073,30239],["assets/minecraft/sounds/mob/sheep/say1.ogg",85595369,9784],["assets/minecraft/sounds/mob/sheep/say2.ogg",85605210,8875],["assets/minecraft/sounds/mob/sheep/say3.ogg",85614142,9150],["assets/minecraft/sounds/mob/sheep/shear.ogg",85623350,6870],["assets/minecraft/sounds/mob/sheep/step1.ogg",85630278,4838],["assets/minecraft/sounds/mob/sheep/step2.ogg",85635174,4819],["assets/minecraft/sounds/mob/sheep/step3.ogg",85640051,4843],["assets/minecraft/sounds/mob/sheep/step4.ogg",85644952,5018],["assets/minecraft/sounds/mob/sheep/step5.ogg",85650028,5185],["assets/minecraft/sounds/mob/silverfish/hit1.ogg",85655275,7371],["assets/minecraft/sounds/mob/silverfish/hit2.ogg",85662708,6717],["assets/minecraft/sounds/mob/silverfish/hit3.ogg",85669487,7205],["assets/minecraft/sounds/mob/silverfish/kill.ogg",85676754,10410],["assets/minecraft/sounds/mob/silverfish/say1.ogg",85687226,6584],["assets/minecraft/sounds/mob/silverfish/say2.ogg",85693872,9782],["assets/minecraft/sounds/mob/silverfish/say3.ogg",85703716,7060],["assets/minecraft/sounds/mob/silverfish/say4.ogg",85710838,6394],["assets/minecraft/sounds/mob/silverfish/step1.ogg",85717295,8382],["assets/minecraft/sounds/mob/silverfish/step2.ogg",85725740,9498],["assets/minecraft/sounds/mob/silverfish/step3.ogg",85735301,9308],["assets/minecraft/sounds/mob/silverfish/step4.ogg",85744672,8842],["assets/minecraft/sounds/mob/skeleton/death.ogg",85753575,17073],["assets/minecraft/sounds/mob/skeleton/hurt1.ogg",85770709,9986],["assets/minecraft/sounds/mob/skeleton/hurt2.ogg",85780756,7798],["assets/minecraft/sounds/mob/skeleton/hurt3.ogg",85788615,8572],["assets/minecraft/sounds/mob/skeleton/hurt4.ogg",85797248,7848],["assets/minecraft/sounds/mob/skeleton/say1.ogg",85805156,8727],["assets/minecraft/sounds/mob/skeleton/say2.ogg",85813943,8485],["assets/minecraft/sounds/mob/skeleton/say3.ogg",85822488,8161],["assets/minecraft/sounds/mob/skeleton/step1.ogg",85830710,8444],["assets/minecraft/sounds/mob/skeleton/step2.ogg",85839215,8333],["assets/minecraft/sounds/mob/skeleton/step3.ogg",85847609,8565],["assets/minecraft/sounds/mob/skeleton/step4.ogg",85856235,8508],["assets/minecraft/sounds/mob/slime/attack1.ogg",85864803,7806],["assets/minecraft/sounds/mob/slime/attack2.ogg",85872669,7391],["assets/minecraft/sounds/mob/slime/big1.ogg",85880117,10917],["assets/minecraft/sounds/mob/slime/big2.ogg",85891091,7931],["assets/minecraft/sounds/mob/slime/big3.ogg",85899079,9436],["assets/minecraft/sounds/mob/slime/big4.ogg",85908572,9871],["assets/minecraft/sounds/mob/slime/small1.ogg",85918502,6269],["assets/minecraft/sounds/mob/slime/small2.ogg",85924830,5518],["assets/minecraft/sounds/mob/slime/small3.ogg",85930407,5314],["assets/minecraft/sounds/mob/slime/small4.ogg",85935780,5387],["assets/minecraft/sounds/mob/slime/small5.ogg",85941226,4826],["assets/minecraft/sounds/mob/spider/death.ogg",85946111,14380],["assets/minecraft/sounds/mob/spider/say1.ogg",85960549,9045],["assets/minecraft/sounds/mob/spider/say2.ogg",85969652,7405],["assets/minecraft/sounds/mob/spider/say3.ogg",85977115,7709],["assets/minecraft/sounds/mob/spider/say4.ogg",85984882,6343],["assets/minecraft/sounds/mob/spider/step1.ogg",85991284,8826],["assets/minecraft/sounds/mob/spider/step2.ogg",86000169,9695],["assets/minecraft/sounds/mob/spider/step3.ogg",86009923,9237],["assets/minecraft/sounds/mob/spider/step4.ogg",86019219,9326],["assets/minecraft/sounds/mob/stray/convert1.ogg",86028606,84308],["assets/minecraft/sounds/mob/stray/convert2.ogg",86112975,88269],["assets/minecraft/sounds/mob/stray/convert3.ogg",86201305,86822],["assets/minecraft/sounds/mob/stray/death1.ogg",86288186,18015],["assets/minecraft/sounds/mob/stray/death2.ogg",86306260,18817],["assets/minecraft/sounds/mob/stray/hurt1.ogg",86325135,8397],["assets/minecraft/sounds/mob/stray/hurt2.ogg",86333590,8126],["assets/minecraft/sounds/mob/stray/hurt3.ogg",86341774,8995],["assets/minecraft/sounds/mob/stray/hurt4.ogg",86350827,8585],["assets/minecraft/sounds/mob/stray/idle1.ogg",86359470,7372],["assets/minecraft/sounds/mob/stray/idle2.ogg",86366900,7470],["assets/minecraft/sounds/mob/stray/idle3.ogg",86374428,7531],["assets/minecraft/sounds/mob/stray/idle4.ogg",86382017,8977],["assets/minecraft/sounds/mob/stray/step1.ogg",86391052,7370],["assets/minecraft/sounds/mob/stray/step2.ogg",86398480,6635],["assets/minecraft/sounds/mob/stray/step3.ogg",86405173,7133],["assets/minecraft/sounds/mob/stray/step4.ogg",86412364,8524],["assets/minecraft/sounds/mob/strider/death1.ogg",86420949,40721],["assets/minecraft/sounds/mob/strider/death2.ogg",86461731,28785],["assets/minecraft/sounds/mob/strider/death3.ogg",86490577,40205],["assets/minecraft/sounds/mob/strider/death4.ogg",86530843,33978],["assets/minecraft/sounds/mob/strider/eat1.ogg",86564880,24326],["assets/minecraft/sounds/mob/strider/eat2.ogg",86589265,25513],["assets/minecraft/sounds/mob/strider/eat3.ogg",86614837,25837],["assets/minecraft/sounds/mob/strider/happy1.ogg",86640735,25683],["assets/minecraft/sounds/mob/strider/happy2.ogg",86666479,34746],["assets/minecraft/sounds/mob/strider/happy3.ogg",86701286,26245],["assets/minecraft/sounds/mob/strider/happy4.ogg",86727592,21561],["assets/minecraft/sounds/mob/strider/happy5.ogg",86749214,28060],["assets/minecraft/sounds/mob/strider/hurt1.ogg",86777334,21844],["assets/minecraft/sounds/mob/strider/hurt2.ogg",86799238,19236],["assets/minecraft/sounds/mob/strider/hurt3.ogg",86818534,23827],["assets/minecraft/sounds/mob/strider/hurt4.ogg",86842421,18306],["assets/minecraft/sounds/mob/strider/idle1.ogg",86860787,16157],["assets/minecraft/sounds/mob/strider/idle2.ogg",86877004,19141],["assets/minecraft/sounds/mob/strider/idle3.ogg",86896205,19681],["assets/minecraft/sounds/mob/strider/idle4.ogg",86915946,13972],["assets/minecraft/sounds/mob/strider/idle5.ogg",86929978,27053],["assets/minecraft/sounds/mob/strider/idle6.ogg",86957091,30717],["assets/minecraft/sounds/mob/strider/retreat1.ogg",86987871,34623],["assets/minecraft/sounds/mob/strider/retreat2.ogg",87022557,44100],["assets/minecraft/sounds/mob/strider/retreat3.ogg",87066720,40211],["assets/minecraft/sounds/mob/strider/retreat4.ogg",87106994,46425],["assets/minecraft/sounds/mob/strider/retreat5.ogg",87153482,46755],["assets/minecraft/sounds/mob/strider/step1.ogg",87200297,27272],["assets/minecraft/sounds/mob/strider/step2.ogg",87227629,26226],["assets/minecraft/sounds/mob/strider/step3.ogg",87253915,27462],["assets/minecraft/sounds/mob/strider/step4.ogg",87281437,19784],["assets/minecraft/sounds/mob/strider/step5.ogg",87301281,24416],["assets/minecraft/sounds/mob/strider/step_lava1.ogg",87325762,27729],["assets/minecraft/sounds/mob/strider/step_lava2.ogg",87353556,32511],["assets/minecraft/sounds/mob/strider/step_lava3.ogg",87386132,30790],["assets/minecraft/sounds/mob/strider/step_lava4.ogg",87416987,42376],["assets/minecraft/sounds/mob/strider/step_lava5.ogg",87459428,34237],["assets/minecraft/sounds/mob/strider/step_lava6.ogg",87493730,33902],["assets/minecraft/sounds/mob/turtle/armor.ogg",87527691,16097],["assets/minecraft/sounds/mob/turtle/baby/death1.ogg",87543853,34252],["assets/minecraft/sounds/mob/turtle/baby/death2.ogg",87578170,40657],["assets/minecraft/sounds/mob/turtle/baby/egg_hatched1.ogg",87618898,40705],["assets/minecraft/sounds/mob/turtle/baby/egg_hatched2.ogg",87659674,34496],["assets/minecraft/sounds/mob/turtle/baby/egg_hatched3.ogg",87694241,41099],["assets/minecraft/sounds/mob/turtle/baby/hurt1.ogg",87735404,20280],["assets/minecraft/sounds/mob/turtle/baby/hurt2.ogg",87755748,20526],["assets/minecraft/sounds/mob/turtle/baby/shamble1.ogg",87776341,11064],["assets/minecraft/sounds/mob/turtle/baby/shamble2.ogg",87787472,14217],["assets/minecraft/sounds/mob/turtle/baby/shamble3.ogg",87801756,11039],["assets/minecraft/sounds/mob/turtle/baby/shamble4.ogg",87812862,14206],["assets/minecraft/sounds/mob/turtle/death1.ogg",87827128,41904],["assets/minecraft/sounds/mob/turtle/death2.ogg",87869092,46779],["assets/minecraft/sounds/mob/turtle/death3.ogg",87915931,46448],["assets/minecraft/sounds/mob/turtle/egg/drop_egg1.ogg",87962446,21626],["assets/minecraft/sounds/mob/turtle/egg/drop_egg2.ogg",87984139,23135],["assets/minecraft/sounds/mob/turtle/egg/egg_break1.ogg",88007342,40508],["assets/minecraft/sounds/mob/turtle/egg/egg_break2.ogg",88047918,34382],["assets/minecraft/sounds/mob/turtle/egg/egg_crack1.ogg",88082368,18227],["assets/minecraft/sounds/mob/turtle/egg/egg_crack2.ogg",88100663,23042],["assets/minecraft/sounds/mob/turtle/egg/egg_crack3.ogg",88123773,22142],["assets/minecraft/sounds/mob/turtle/egg/egg_crack4.ogg",88145983,16180],["assets/minecraft/sounds/mob/turtle/egg/egg_crack5.ogg",88162231,22462],["assets/minecraft/sounds/mob/turtle/egg/jump_egg1.ogg",88184760,12528],["assets/minecraft/sounds/mob/turtle/egg/jump_egg2.ogg",88197355,15619],["assets/minecraft/sounds/mob/turtle/egg/jump_egg3.ogg",88213041,14623],["assets/minecraft/sounds/mob/turtle/egg/jump_egg4.ogg",88227731,18705],["assets/minecraft/sounds/mob/turtle/hurt1.ogg",88246495,20170],["assets/minecraft/sounds/mob/turtle/hurt2.ogg",88266724,18385],["assets/minecraft/sounds/mob/turtle/hurt3.ogg",88285168,22635],["assets/minecraft/sounds/mob/turtle/hurt4.ogg",88307862,16727],["assets/minecraft/sounds/mob/turtle/hurt5.ogg",88324648,18333],["assets/minecraft/sounds/mob/turtle/idle1.ogg",88343040,16977],["assets/minecraft/sounds/mob/turtle/idle2.ogg",88360076,20687],["assets/minecraft/sounds/mob/turtle/idle3.ogg",88380822,22078],["assets/minecraft/sounds/mob/turtle/swim/swim1.ogg",88402964,29316],["assets/minecraft/sounds/mob/turtle/swim/swim2.ogg",88432344,31561],["assets/minecraft/sounds/mob/turtle/swim/swim3.ogg",88463969,34277],["assets/minecraft/sounds/mob/turtle/swim/swim4.ogg",88498310,31553],["assets/minecraft/sounds/mob/turtle/swim/swim5.ogg",88529927,23774],["assets/minecraft/sounds/mob/turtle/walk1.ogg",88553760,19619],["assets/minecraft/sounds/mob/turtle/walk2.ogg",88573438,18554],["assets/minecraft/sounds/mob/turtle/walk3.ogg",88592051,17903],["assets/minecraft/sounds/mob/turtle/walk4.ogg",88610013,19344],["assets/minecraft/sounds/mob/turtle/walk5.ogg",88629416,17815],["assets/minecraft/sounds/mob/vex/charge1.ogg",88647289,20167],["assets/minecraft/sounds/mob/vex/charge2.ogg",88667514,20344],["assets/minecraft/sounds/mob/vex/charge3.ogg",88687916,23488],["assets/minecraft/sounds/mob/vex/death1.ogg",88711461,15245],["assets/minecraft/sounds/mob/vex/death2.ogg",88726763,15298],["assets/minecraft/sounds/mob/vex/hurt1.ogg",88742117,15388],["assets/minecraft/sounds/mob/vex/hurt2.ogg",88757561,15839],["assets/minecraft/sounds/mob/vex/idle1.ogg",88773456,16578],["assets/minecraft/sounds/mob/vex/idle2.ogg",88790090,22480],["assets/minecraft/sounds/mob/vex/idle3.ogg",88812626,24561],["assets/minecraft/sounds/mob/vex/idle4.ogg",88837243,26684],["assets/minecraft/sounds/mob/villager/death.ogg",88863988,8428],["assets/minecraft/sounds/mob/villager/haggle1.ogg",88872479,7104],["assets/minecraft/sounds/mob/villager/haggle2.ogg",88879646,6911],["assets/minecraft/sounds/mob/villager/haggle3.ogg",88886620,6891],["assets/minecraft/sounds/mob/villager/hit1.ogg",88893571,5843],["assets/minecraft/sounds/mob/villager/hit2.ogg",88899474,5455],["assets/minecraft/sounds/mob/villager/hit3.ogg",88904989,5424],["assets/minecraft/sounds/mob/villager/hit4.ogg",88910473,5160],["assets/minecraft/sounds/mob/villager/idle1.ogg",88915694,8605],["assets/minecraft/sounds/mob/villager/idle2.ogg",88924360,10948],["assets/minecraft/sounds/mob/villager/idle3.ogg",88935369,7106],["assets/minecraft/sounds/mob/villager/no1.ogg",88942534,7715],["assets/minecraft/sounds/mob/villager/no2.ogg",88950308,7051],["assets/minecraft/sounds/mob/villager/no3.ogg",88957418,8697],["assets/minecraft/sounds/mob/villager/yes1.ogg",88966175,9191],["assets/minecraft/sounds/mob/villager/yes2.ogg",88975426,11025],["assets/minecraft/sounds/mob/villager/yes3.ogg",88986511,6712],["assets/minecraft/sounds/mob/vindication_illager/celebrate1.ogg",88993300,27448],["assets/minecraft/sounds/mob/vindication_illager/celebrate2.ogg",89020825,26319],["assets/minecraft/sounds/mob/vindication_illager/death1.ogg",89047217,7464],["assets/minecraft/sounds/mob/vindication_illager/death2.ogg",89054754,7343],["assets/minecraft/sounds/mob/vindication_illager/hurt1.ogg",89062169,6290],["assets/minecraft/sounds/mob/vindication_illager/hurt2.ogg",89068531,6573],["assets/minecraft/sounds/mob/vindication_illager/hurt3.ogg",89075176,6764],["assets/minecraft/sounds/mob/vindication_illager/idle1.ogg",89082012,8206],["assets/minecraft/sounds/mob/vindication_illager/idle2.ogg",89090290,6707],["assets/minecraft/sounds/mob/vindication_illager/idle3.ogg",89097069,6572],["assets/minecraft/sounds/mob/vindication_illager/idle4.ogg",89103713,8166],["assets/minecraft/sounds/mob/vindication_illager/idle5.ogg",89111951,7219],["assets/minecraft/sounds/mob/wandering_trader/appeared1.ogg",89119243,26806],["assets/minecraft/sounds/mob/wandering_trader/appeared2.ogg",89146122,36095],["assets/minecraft/sounds/mob/wandering_trader/death.ogg",89182286,20779],["assets/minecraft/sounds/mob/wandering_trader/disappeared1.ogg",89203141,22762],["assets/minecraft/sounds/mob/wandering_trader/disappeared2.ogg",89225979,28999],["assets/minecraft/sounds/mob/wandering_trader/drink_milk1.ogg",89255053,20906],["assets/minecraft/sounds/mob/wandering_trader/drink_milk2.ogg",89276034,20845],["assets/minecraft/sounds/mob/wandering_trader/drink_milk3.ogg",89296954,25723],["assets/minecraft/sounds/mob/wandering_trader/drink_milk4.ogg",89322752,28875],["assets/minecraft/sounds/mob/wandering_trader/drink_milk5.ogg",89351702,21952],["assets/minecraft/sounds/mob/wandering_trader/drink_potion.ogg",89373730,13742],["assets/minecraft/sounds/mob/wandering_trader/haggle1.ogg",89387543,29245],["assets/minecraft/sounds/mob/wandering_trader/haggle2.ogg",89416859,29577],["assets/minecraft/sounds/mob/wandering_trader/haggle3.ogg",89446507,11908],["assets/minecraft/sounds/mob/wandering_trader/hurt1.ogg",89458484,13985],["assets/minecraft/sounds/mob/wandering_trader/hurt2.ogg",89472538,11984],["assets/minecraft/sounds/mob/wandering_trader/hurt3.ogg",89484591,11670],["assets/minecraft/sounds/mob/wandering_trader/hurt4.ogg",89496330,13629],["assets/minecraft/sounds/mob/wandering_trader/idle1.ogg",89510028,14936],["assets/minecraft/sounds/mob/wandering_trader/idle2.ogg",89525033,19854],["assets/minecraft/sounds/mob/wandering_trader/idle3.ogg",89544956,30358],["assets/minecraft/sounds/mob/wandering_trader/idle4.ogg",89575383,23366],["assets/minecraft/sounds/mob/wandering_trader/idle5.ogg",89598818,15501],["assets/minecraft/sounds/mob/wandering_trader/no1.ogg",89614386,20436],["assets/minecraft/sounds/mob/wandering_trader/no2.ogg",89634889,25278],["assets/minecraft/sounds/mob/wandering_trader/no3.ogg",89660234,30394],["assets/minecraft/sounds/mob/wandering_trader/no4.ogg",89690695,18414],["assets/minecraft/sounds/mob/wandering_trader/no5.ogg",89709176,22823],["assets/minecraft/sounds/mob/wandering_trader/reappeared1.ogg",89732074,35041],["assets/minecraft/sounds/mob/wandering_trader/reappeared2.ogg",89767190,26562],["assets/minecraft/sounds/mob/wandering_trader/yes1.ogg",89793820,21230],["assets/minecraft/sounds/mob/wandering_trader/yes2.ogg",89815118,21564],["assets/minecraft/sounds/mob/wandering_trader/yes3.ogg",89836750,22377],["assets/minecraft/sounds/mob/wandering_trader/yes4.ogg",89859195,30561],["assets/minecraft/sounds/mob/wither/death.ogg",89889815,62674],["assets/minecraft/sounds/mob/wither/hurt1.ogg",89952548,16650],["assets/minecraft/sounds/mob/wither/hurt2.ogg",89969257,16744],["assets/minecraft/sounds/mob/wither/hurt3.ogg",89986060,16731],["assets/minecraft/sounds/mob/wither/hurt4.ogg",90002850,16699],["assets/minecraft/sounds/mob/wither/idle1.ogg",90019608,19699],["assets/minecraft/sounds/mob/wither/idle2.ogg",90039366,19332],["assets/minecraft/sounds/mob/wither/idle3.ogg",90058757,19307],["assets/minecraft/sounds/mob/wither/idle4.ogg",90078123,19355],["assets/minecraft/sounds/mob/wither/shoot.ogg",90097537,11481],["assets/minecraft/sounds/mob/wither/spawn.ogg",90109077,151896],["assets/minecraft/sounds/mob/wither_skeleton/death1.ogg",90261042,15618],["assets/minecraft/sounds/mob/wither_skeleton/death2.ogg",90276729,16220],["assets/minecraft/sounds/mob/wither_skeleton/hurt1.ogg",90293017,13847],["assets/minecraft/sounds/mob/wither_skeleton/hurt2.ogg",90306932,12306],["assets/minecraft/sounds/mob/wither_skeleton/hurt3.ogg",90319306,11285],["assets/minecraft/sounds/mob/wither_skeleton/hurt4.ogg",90330659,12448],["assets/minecraft/sounds/mob/wither_skeleton/idle1.ogg",90343175,28586],["assets/minecraft/sounds/mob/wither_skeleton/idle2.ogg",90371829,30936],["assets/minecraft/sounds/mob/wither_skeleton/idle3.ogg",90402833,25853],["assets/minecraft/sounds/mob/wither_skeleton/step1.ogg",90428754,8994],["assets/minecraft/sounds/mob/wither_skeleton/step2.ogg",90437816,8304],["assets/minecraft/sounds/mob/wither_skeleton/step3.ogg",90446188,8738],["assets/minecraft/sounds/mob/wither_skeleton/step4.ogg",90454994,9032],["assets/minecraft/sounds/mob/wolf/bark1.ogg",90464083,5398],["assets/minecraft/sounds/mob/wolf/bark2.ogg",90469538,5447],["assets/minecraft/sounds/mob/wolf/bark3.ogg",90475042,5645],["assets/minecraft/sounds/mob/wolf/death.ogg",90480744,7474],["assets/minecraft/sounds/mob/wolf/growl1.ogg",90488276,12761],["assets/minecraft/sounds/mob/wolf/growl2.ogg",90501095,10311],["assets/minecraft/sounds/mob/wolf/growl3.ogg",90511464,13663],["assets/minecraft/sounds/mob/wolf/howl1.ogg",90525184,16994],["assets/minecraft/sounds/mob/wolf/howl2.ogg",90542235,18136],["assets/minecraft/sounds/mob/wolf/hurt1.ogg",90560428,6164],["assets/minecraft/sounds/mob/wolf/hurt2.ogg",90566649,6082],["assets/minecraft/sounds/mob/wolf/hurt3.ogg",90572788,6381],["assets/minecraft/sounds/mob/wolf/panting.ogg",90579228,7380],["assets/minecraft/sounds/mob/wolf/shake.ogg",90586665,13502],["assets/minecraft/sounds/mob/wolf/step1.ogg",90600224,4777],["assets/minecraft/sounds/mob/wolf/step2.ogg",90605058,4766],["assets/minecraft/sounds/mob/wolf/step3.ogg",90609881,4745],["assets/minecraft/sounds/mob/wolf/step4.ogg",90614683,4869],["assets/minecraft/sounds/mob/wolf/step5.ogg",90619609,5143],["assets/minecraft/sounds/mob/wolf/whine.ogg",90624809,7846],["assets/minecraft/sounds/mob/zoglin/angry1.ogg",90632715,29379],["assets/minecraft/sounds/mob/zoglin/angry2.ogg",90662154,30496],["assets/minecraft/sounds/mob/zoglin/angry3.ogg",90692710,38843],["assets/minecraft/sounds/mob/zoglin/attack1.ogg",90731614,20758],["assets/minecraft/sounds/mob/zoglin/attack2.ogg",90752433,36440],["assets/minecraft/sounds/mob/zoglin/death1.ogg",90788933,43554],["assets/minecraft/sounds/mob/zoglin/death2.ogg",90832547,39798],["assets/minecraft/sounds/mob/zoglin/death3.ogg",90872405,46586],["assets/minecraft/sounds/mob/zoglin/hurt1.ogg",90919050,31986],["assets/minecraft/sounds/mob/zoglin/hurt2.ogg",90951095,18672],["assets/minecraft/sounds/mob/zoglin/hurt3.ogg",90969826,26353],["assets/minecraft/sounds/mob/zoglin/idle1.ogg",90996238,30173],["assets/minecraft/sounds/mob/zoglin/idle2.ogg",91026470,32536],["assets/minecraft/sounds/mob/zoglin/idle3.ogg",91059065,25288],["assets/minecraft/sounds/mob/zoglin/idle4.ogg",91084412,27944],["assets/minecraft/sounds/mob/zoglin/idle5.ogg",91112415,20726],["assets/minecraft/sounds/mob/zoglin/idle6.ogg",91133200,27704],["assets/minecraft/sounds/mob/zoglin/step1.ogg",91160963,35091],["assets/minecraft/sounds/mob/zoglin/step2.ogg",91196113,31943],["assets/minecraft/sounds/mob/zoglin/step3.ogg",91228115,27843],["assets/minecraft/sounds/mob/zoglin/step4.ogg",91256017,28037],["assets/minecraft/sounds/mob/zoglin/step5.ogg",91284113,33484],["assets/minecraft/sounds/mob/zombie/death.ogg",91317656,9836],["assets/minecraft/sounds/mob/zombie/hurt1.ogg",91327551,11047],["assets/minecraft/sounds/mob/zombie/hurt2.ogg",91338657,11005],["assets/minecraft/sounds/mob/zombie/infect.ogg",91349722,20085],["assets/minecraft/sounds/mob/zombie/metal1.ogg",91369867,8632],["assets/minecraft/sounds/mob/zombie/metal2.ogg",91378559,8889],["assets/minecraft/sounds/mob/zombie/metal3.ogg",91387508,8843],["assets/minecraft/sounds/mob/zombie/remedy.ogg",91396411,38114],["assets/minecraft/sounds/mob/zombie/say1.ogg",91434583,16877],["assets/minecraft/sounds/mob/zombie/say2.ogg",91451518,15423],["assets/minecraft/sounds/mob/zombie/say3.ogg",91466999,19806],["assets/minecraft/sounds/mob/zombie/step1.ogg",91486864,13871],["assets/minecraft/sounds/mob/zombie/step2.ogg",91500794,12214],["assets/minecraft/sounds/mob/zombie/step3.ogg",91513067,11734],["assets/minecraft/sounds/mob/zombie/step4.ogg",91524860,9822],["assets/minecraft/sounds/mob/zombie/step5.ogg",91534741,14377],["assets/minecraft/sounds/mob/zombie/unfect.ogg",91549178,19917],["assets/minecraft/sounds/mob/zombie/wood1.ogg",91569154,7761],["assets/minecraft/sounds/mob/zombie/wood2.ogg",91576974,7649],["assets/minecraft/sounds/mob/zombie/wood3.ogg",91584682,8090],["assets/minecraft/sounds/mob/zombie/wood4.ogg",91592831,7608],["assets/minecraft/sounds/mob/zombie/woodbreak.ogg",91600502,10929],["assets/minecraft/sounds/mob/zombie_villager/death.ogg",91611499,10274],["assets/minecraft/sounds/mob/zombie_villager/hurt1.ogg",91621841,11898],["assets/minecraft/sounds/mob/zombie_villager/hurt2.ogg",91633807,11968],["assets/minecraft/sounds/mob/zombie_villager/say1.ogg",91645842,13397],["assets/minecraft/sounds/mob/zombie_villager/say2.ogg",91659306,13458],["assets/minecraft/sounds/mob/zombie_villager/say3.ogg",91672831,18807],["assets/minecraft/sounds/mob/zombified_piglin/zpig1.ogg",91691707,8536],["assets/minecraft/sounds/mob/zombified_piglin/zpig2.ogg",91700312,10038],["assets/minecraft/sounds/mob/zombified_piglin/zpig3.ogg",91710419,5916],["assets/minecraft/sounds/mob/zombified_piglin/zpig4.ogg",91716404,7066],["assets/minecraft/sounds/mob/zombified_piglin/zpigangry1.ogg",91723544,8946],["assets/minecraft/sounds/mob/zombified_piglin/zpigangry2.ogg",91732564,5789],["assets/minecraft/sounds/mob/zombified_piglin/zpigangry3.ogg",91738427,9061],["assets/minecraft/sounds/mob/zombified_piglin/zpigangry4.ogg",91747562,9925],["assets/minecraft/sounds/mob/zombified_piglin/zpigdeath.ogg",91757560,10357],["assets/minecraft/sounds/mob/zombified_piglin/zpighurt1.ogg",91767990,6935],["assets/minecraft/sounds/mob/zombified_piglin/zpighurt2.ogg",91774998,6245],["assets/minecraft/sounds/note/banjo.ogg",91781296,13285],["assets/minecraft/sounds/note/bass.ogg",91794633,5479],["assets/minecraft/sounds/note/bassattack.ogg",91800170,5574],["assets/minecraft/sounds/note/bd.ogg",91805794,3850],["assets/minecraft/sounds/note/bell.ogg",91809696,5907],["assets/minecraft/sounds/note/bit.ogg",91815654,12618],["assets/minecraft/sounds/note/cow_bell.ogg",91828328,8428],["assets/minecraft/sounds/note/didgeridoo.ogg",91836814,12012],["assets/minecraft/sounds/note/flute.ogg",91848879,8137],["assets/minecraft/sounds/note/guitar.ogg",91857070,7989],["assets/minecraft/sounds/note/harp.ogg",91865111,6137],["assets/minecraft/sounds/note/harp2.ogg",91871301,7533],["assets/minecraft/sounds/note/hat.ogg",91878885,3880],["assets/minecraft/sounds/note/icechime.ogg",91882821,11139],["assets/minecraft/sounds/note/iron_xylophone.ogg",91894022,9559],["assets/minecraft/sounds/note/pling.ogg",91903634,6274],["assets/minecraft/sounds/note/snare.ogg",91909961,3969],["assets/minecraft/sounds/note/xylobone.ogg",91913986,4689],["assets/minecraft/sounds/portal/portal.ogg",91918731,25153],["assets/minecraft/sounds/portal/travel.ogg",91943940,54283],["assets/minecraft/sounds/portal/trigger.ogg",91998280,24992],["assets/minecraft/sounds/random/anvil_break.ogg",92023333,13741],["assets/minecraft/sounds/random/anvil_land.ogg",92037134,9210],["assets/minecraft/sounds/random/anvil_use.ogg",92046403,13633],["assets/minecraft/sounds/random/bow.ogg",92060089,6658],["assets/minecraft/sounds/random/bowhit1.ogg",92066804,11106],["assets/minecraft/sounds/random/bowhit2.ogg",92077967,10640],["assets/minecraft/sounds/random/bowhit3.ogg",92088664,13252],["assets/minecraft/sounds/random/bowhit4.ogg",92101973,15430],["assets/minecraft/sounds/random/break.ogg",92117458,6551],["assets/minecraft/sounds/random/breath.ogg",92124065,14331],["assets/minecraft/sounds/random/burp.ogg",92138450,6337],["assets/minecraft/sounds/random/chestclosed.ogg",92144848,7779],["assets/minecraft/sounds/random/chestopen.ogg",92152686,8703],["assets/minecraft/sounds/random/classic_hurt.ogg",92161451,11499],["assets/minecraft/sounds/random/click.ogg",92173005,9138],["assets/minecraft/sounds/random/click_stereo.ogg",92182205,7046],["assets/minecraft/sounds/random/door_close.ogg",92189311,6510],["assets/minecraft/sounds/random/door_open.ogg",92195880,7536],["assets/minecraft/sounds/random/drink.ogg",92203471,7734],["assets/minecraft/sounds/random/eat1.ogg",92211259,5678],["assets/minecraft/sounds/random/eat2.ogg",92216991,5677],["assets/minecraft/sounds/random/eat3.ogg",92222722,5813],["assets/minecraft/sounds/random/explode1.ogg",92228593,19732],["assets/minecraft/sounds/random/explode2.ogg",92248383,25246],["assets/minecraft/sounds/random/explode3.ogg",92273687,25298],["assets/minecraft/sounds/random/explode4.ogg",92299043,25090],["assets/minecraft/sounds/random/fizz.ogg",92324187,17002],["assets/minecraft/sounds/random/fuse.ogg",92341243,29271],["assets/minecraft/sounds/random/glass1.ogg",92370570,7443],["assets/minecraft/sounds/random/glass2.ogg",92378069,7532],["assets/minecraft/sounds/random/glass3.ogg",92385657,7592],["assets/minecraft/sounds/random/levelup.ogg",92393306,15799],["assets/minecraft/sounds/random/orb.ogg",92409158,7139],["assets/minecraft/sounds/random/pop.ogg",92416350,4193],["assets/minecraft/sounds/random/splash.ogg",92420599,11333],["assets/minecraft/sounds/random/successful_hit.ogg",92431996,7139],["assets/minecraft/sounds/random/wood_click.ogg",92439195,4385],["assets/minecraft/sounds/step/cloth1.ogg",92443634,4832],["assets/minecraft/sounds/step/cloth2.ogg",92448520,4862],["assets/minecraft/sounds/step/cloth3.ogg",92453436,4897],["assets/minecraft/sounds/step/cloth4.ogg",92458387,4844],["assets/minecraft/sounds/step/coral1.ogg",92463285,17020],["assets/minecraft/sounds/step/coral2.ogg",92480359,14791],["assets/minecraft/sounds/step/coral3.ogg",92495204,17802],["assets/minecraft/sounds/step/coral4.ogg",92513060,16582],["assets/minecraft/sounds/step/coral5.ogg",92529696,16905],["assets/minecraft/sounds/step/coral6.ogg",92546655,18439],["assets/minecraft/sounds/step/grass1.ogg",92565148,7126],["assets/minecraft/sounds/step/grass2.ogg",92572328,8131],["assets/minecraft/sounds/step/grass3.ogg",92580513,7013],["assets/minecraft/sounds/step/grass4.ogg",92587580,7377],["assets/minecraft/sounds/step/grass5.ogg",92595011,7801],["assets/minecraft/sounds/step/grass6.ogg",92602866,7709],["assets/minecraft/sounds/step/gravel1.ogg",92610630,7757],["assets/minecraft/sounds/step/gravel2.ogg",92618442,7921],["assets/minecraft/sounds/step/gravel3.ogg",92626418,7488],["assets/minecraft/sounds/step/gravel4.ogg",92633961,8075],["assets/minecraft/sounds/step/ladder1.ogg",92642091,6021],["assets/minecraft/sounds/step/ladder2.ogg",92648167,6125],["assets/minecraft/sounds/step/ladder3.ogg",92654347,6281],["assets/minecraft/sounds/step/ladder4.ogg",92660683,6182],["assets/minecraft/sounds/step/ladder5.ogg",92666920,6077],["assets/minecraft/sounds/step/sand1.ogg",92673050,5123],["assets/minecraft/sounds/step/sand2.ogg",92678226,5114],["assets/minecraft/sounds/step/sand3.ogg",92683393,5144],["assets/minecraft/sounds/step/sand4.ogg",92688590,5321],["assets/minecraft/sounds/step/sand5.ogg",92693964,5182],["assets/minecraft/sounds/step/scaffold1.ogg",92699203,15004],["assets/minecraft/sounds/step/scaffold2.ogg",92714264,12789],["assets/minecraft/sounds/step/scaffold3.ogg",92727110,14578],["assets/minecraft/sounds/step/scaffold4.ogg",92741745,12740],["assets/minecraft/sounds/step/scaffold5.ogg",92754542,15157],["assets/minecraft/sounds/step/scaffold6.ogg",92769756,12097],["assets/minecraft/sounds/step/scaffold7.ogg",92781910,15382],["assets/minecraft/sounds/step/snow1.ogg",92797345,6532],["assets/minecraft/sounds/step/snow2.ogg",92803930,6567],["assets/minecraft/sounds/step/snow3.ogg",92810550,6540],["assets/minecraft/sounds/step/snow4.ogg",92817143,6501],["assets/minecraft/sounds/step/stone1.ogg",92823698,8012],["assets/minecraft/sounds/step/stone2.ogg",92831764,7086],["assets/minecraft/sounds/step/stone3.ogg",92838904,6631],["assets/minecraft/sounds/step/stone4.ogg",92845589,7520],["assets/minecraft/sounds/step/stone5.ogg",92853163,7752],["assets/minecraft/sounds/step/stone6.ogg",92860969,8178],["assets/minecraft/sounds/step/wet_grass1.ogg",92869205,14685],["assets/minecraft/sounds/step/wet_grass2.ogg",92883948,15897],["assets/minecraft/sounds/step/wet_grass3.ogg",92899903,15121],["assets/minecraft/sounds/step/wet_grass4.ogg",92915082,13456],["assets/minecraft/sounds/step/wet_grass5.ogg",92928596,16871],["assets/minecraft/sounds/step/wet_grass6.ogg",92945525,15414],["assets/minecraft/sounds/step/wood1.ogg",92960992,17045],["assets/minecraft/sounds/step/wood2.ogg",92978090,18859],["assets/minecraft/sounds/step/wood3.ogg",92997002,18392],["assets/minecraft/sounds/step/wood4.ogg",93015447,19219],["assets/minecraft/sounds/step/wood5.ogg",93034719,23537],["assets/minecraft/sounds/step/wood6.ogg",93058309,19911],["assets/minecraft/sounds/tile/piston/in.ogg",93078277,5900],["assets/minecraft/sounds/tile/piston/out.ogg",93084235,6059],["assets/minecraft/sounds/ui/cartography_table/drawmap1.ogg",93090366,6699],["assets/minecraft/sounds/ui/cartography_table/drawmap2.ogg",93097137,6205],["assets/minecraft/sounds/ui/cartography_table/drawmap3.ogg",93103414,6556],["assets/minecraft/sounds/ui/loom/select_pattern1.ogg",93110036,22942],["assets/minecraft/sounds/ui/loom/select_pattern2.ogg",93133044,20436],["assets/minecraft/sounds/ui/loom/select_pattern3.ogg",93153546,22195],["assets/minecraft/sounds/ui/loom/select_pattern4.ogg",93175807,21082],["assets/minecraft/sounds/ui/loom/select_pattern5.ogg",93196955,26038],["assets/minecraft/sounds/ui/loom/take_result1.ogg",93223056,18659],["assets/minecraft/sounds/ui/loom/take_result2.ogg",93241778,21497],["assets/minecraft/sounds/ui/stonecutter/cut1.ogg",93263337,6235],["assets/minecraft/sounds/ui/stonecutter/cut2.ogg",93269634,6247],["assets/minecraft/sounds/ui/toast/challenge_complete.ogg",93275951,91536],["assets/minecraft/sounds/ui/toast/in.ogg",93367541,20040],["assets/minecraft/sounds/ui/toast/out.ogg",93387636,19939]],"sha1":"3a4297f70ed9bdeedab1e1ab2bc49708e5d1bd52"},"music.epk":{"size":184382073,"entries":[["assets/minecraft/sounds/music/game/calm1.ogg",129,2530812],["assets/minecraft/sounds/music/game/calm2.ogg",2531000,1976731],["assets/minecraft/sounds/music/game/calm3.ogg",4507790,2232651],["assets/minecraft/sounds/music/game/creative/creative1.ogg",6740513,4271435],["assets/minecraft/sounds/music/game/creative/creative2.ogg",11012020,3704574],["assets/minecraft/sounds/music/game/creative/creative3.ogg",14716666,3834148],["assets/minecraft/sounds/music/game/creative/creative4.ogg",18550886,3668042],["assets/minecraft/sounds/music/game/creative/creative5.ogg",22219000,5532231],["assets/minecraft/sounds/music/game/creative/creative6.ogg",27751303,5468843],["assets/minecraft/sounds/music/game/end/boss.ogg",33220208,3329788],["assets/minecraft/sounds/music/game/end/credits.ogg",36550061,6065908],["assets/minecraft/sounds/music/game/end/end.ogg",42616030,9914930],["assets/minecraft/sounds/music/game/hal1.ogg",52531018,1972217],["assets/minecraft/sounds/music/game/hal2.ogg",54503293,1754429],["assets/minecraft/sounds/music/game/hal3.ogg",56257780,1923269],["assets/minecraft/sounds/music/game/hal4.ogg",58181107,2558252],["assets/minecraft/sounds/music/game/nether/crimson_forest/chrysopoeia.ogg",60739446,15903050],["assets/minecraft/sounds/music/game/nether/nether1.ogg",76642564,2731933],["assets/minecraft/sounds/music/game/nether/nether2.ogg",79374565,2783300],["assets/minecraft/sounds/music/game/nether/nether3.ogg",82157933,2460079],["assets/minecraft/sounds/music/game/nether/nether4.ogg",84618080,2771287],["assets/minecraft/sounds/music/game/nether/nether_wastes/rubedo.ogg",87389448,15843127],["assets/minecraft/sounds/music/game/nether/soulsand_valley/so_below.ogg",103232660,16374197],["assets/minecraft/sounds/music/game/nuance1.ogg",119606918,156322],["assets/minecraft/sounds/music/game/nuance2.ogg",119763301,219029],["assets/minecraft/sounds/music/game/piano1.ogg",119982390,542805],["assets/minecraft/sounds/music/game/piano2.ogg",120525255,824333],["assets/minecraft/sounds/music/game/piano3.ogg",121349648,2665984],["assets/minecraft/sounds/music/game/water/axolotl.ogg",124015699,10423856],["assets/minecraft/sounds/music/game/water/dragon_fish.ogg",134439626,12241436],["assets/minecraft/sounds/music/game/water/shuniji.ogg",146681129,8697303],["assets/minecraft/sounds/music/menu/menu1.ogg",155378491,1744657],["assets/minecraft/sounds/music/menu/menu2.ogg",157123207,1809290],["assets/minecraft/sounds/music/menu/menu3.ogg",158932556,1724614],["assets/minecraft/sounds/music/menu/menu4.ogg",160657229,2017245],["assets/minecraft/sounds/records/11.ogg",162674527,591997],["assets/minecraft/sounds/records/13.ogg",163266577,1071028],["assets/minecraft/sounds/records/blocks.ogg",164337662,2587419],["assets/minecraft/sounds/records/cat.ogg",166925135,1286636],["assets/minecraft/sounds/records/chirp.ogg",168211827,1379756],["assets/minecraft/sounds/records/far.ogg",169591637,1285938],["assets/minecraft/sounds/records/mall.ogg",170877630,1430016],["assets/minecraft/sounds/records/mellohi.ogg",172307704,663709],["assets/minecraft/sounds/records/pigstep.ogg",172971471,4838555],["assets/minecraft/sounds/records/stal.ogg",177810081,1180789],["assets/minecraft/sounds/records/strad.ogg",178990926,1558180],["assets/minecraft/sounds/records/wait.ogg",180549161,1845255],["assets/minecraft/sounds/records/ward.ogg",182394471,1987588]],"sha1":"6c73abe63199262a66fab473793090d559b255a1"}}};
/*
 * Eaglercraft 26.4 web — lazy EPK staging for audio packs.
 *
 * assets.epk is small (10 MB on disk / 22 MB of files) and is read synchronously by the
 * vanilla ResourceManager during resource reload, so it keeps the original in-memory Java
 * path. sounds.epk (90 MB) and music.epk (295 MB) are different: they are only consulted
 * when a sound/music track starts. Their EPK entry index is shipped as a small generated
 * script (epk-index.js, ~450 KB, injected by selectPack() below), so at boot we know
 * every path -> {pack, offset, len} without touching the pack bytes.
 *
 * Two packs: the original (default) and the opt-in lite Opus pack under lite/ (same
 * file names, its own lite/epk-index.js). ?audio=lite or ?audio=original chooses and
 * is remembered in localStorage; only the chosen pack is downloaded. The lite pack is
 * used only if the browser decodes Ogg Opus.
 *
 * The packs themselves are downloaded ONCE and streamed into browser storage (OPFS
 * preferred, IndexedDB in 1 MiB chunks otherwise) in the background. Without storage,
 * each entry is read with an HTTP Range request. Only the small path index lives
 * in memory. Files are served on demand:
 *
 *   read(path, cb)      -> ArrayBuffer of one entry (sound effects, decoded on first play)
 *   streamUrl(path, cb) -> blob: URL for one entry (music/records, played by an <audio>
 *                          element + MediaElementAudioSourceNode and never decoded into
 *                          an AudioBuffer)
 *
 * The staged copies are keyed by their sha1 from the index; without one by the page build id (sha256 over classes.wasm, this shell
 * and the EPK files), so a new build invalidates them. If a file is requested before its
 * pack finished staging, a bounded HTTP Range request fetches only that entry (servers
 * that ignore Range are detected and we wait for staging instead of pulling the whole
 * pack into memory).
 *
 * Audio bytes are stored byte-for-byte as shipped in the EPK (no re-encoding, no trimming).
 * The uncompressed EPK layout is random access (compression '0'): every FILE entry is
 *   type(4) nameLen(1) name len(4) crc(4) data(len-5) ':' '>'
 */
(function () {
	"use strict";

	var STORE_DIR = "eaglercraft_1_17_1_epk-v1";
	var DB_NAME = "eaglercraft_1_17_1_epk";
	var DB_STORE = "packs";

	function log(s) {
		try { (window.__log || []).push("L:[epk-store] " + s); } catch (e) {}
	}
	function warn(s) {
		try { (window.__log || []).push("W:[epk-store] " + s); } catch (e) {}
	}

	var CHUNK = 1048576;
	var PREF_KEY = "eaglercraft.audioPack";
	var variant = "original";
	function rawIndex() {
		return (window.__eaglerEpkIndex && window.__eaglerEpkIndex.packs) || null;
	}
	var index = Object.create(null);   // full EPK path -> { pack, offset, len }
	var packs = Object.create(null);   // pack name -> pack record
	var urls = Object.create(null);    // object URL -> true (revoke bookkeeping)
	var indexCount = 0;
	var configured = false;

	function basename(u) {
		try {
			var s = String(u || "").split("/").pop();
			return s.split("?")[0].split("#")[0];
		} catch (e) { return ""; }
	}

	function buildId() {
		return (typeof window.__eaglerBuildId === "string" && window.__eaglerBuildId)
			? window.__eaglerBuildId : "dev";
	}

	// ---- storage backends ---------------------------------------------------

	var opfsRootPromise = null;
	function opfsRoot() {
		if (opfsRootPromise) return opfsRootPromise;
		opfsRootPromise = (async function () {
			try {
				if (typeof navigator === "undefined" || !navigator.storage
						|| typeof navigator.storage.getDirectory !== "function") return null;
				var root = await navigator.storage.getDirectory();
				return await root.getDirectoryHandle(STORE_DIR, { create: true });
			} catch (e) {
				warn("OPFS unavailable: " + e);
				return null;
			}
		})();
		return opfsRootPromise;
	}

	var dbPromise = null;
	function idb() {
		if (dbPromise) return dbPromise;
		dbPromise = new Promise(function (resolve) {
			try {
				if (typeof indexedDB === "undefined") { resolve(null); return; }
				var req = indexedDB.open(DB_NAME, 1);
				req.onupgradeneeded = function () {
					var db = req.result;
					if (!db.objectStoreNames.contains(DB_STORE)) db.createObjectStore(DB_STORE);
				};
				req.onsuccess = function () { resolve(req.result); };
				req.onerror = function () { warn("IndexedDB unavailable: " + req.error); resolve(null); };
			} catch (e) { resolve(null); }
		});
		return dbPromise;
	}
	function idbGet(key) {
		return idb().then(function (db) {
			if (!db) return null;
			return new Promise(function (resolve) {
				try {
					var tx = db.transaction(DB_STORE, "readonly");
					var req = tx.objectStore(DB_STORE).get(key);
					req.onsuccess = function () { resolve(req.result || null); };
					req.onerror = function () { resolve(null); };
				} catch (e) { resolve(null); }
			});
		});
	}
	function idbPut(key, blob) {
		return idb().then(function (db) {
			if (!db) return false;
			return new Promise(function (resolve) {
				try {
					var tx = db.transaction(DB_STORE, "readwrite");
					tx.objectStore(DB_STORE).put(blob, key);
					tx.oncomplete = function () { resolve(true); };
					tx.onerror = function () { resolve(false); };
					tx.onabort = function () { resolve(false); };
				} catch (e) { resolve(false); }
			});
		});
	}

	function idbDelete(key) {
		return idb().then(function (db) {
			if (!db) return;
			try { db.transaction(DB_STORE, "readwrite").objectStore(DB_STORE).delete(key); } catch (e) {}
		});
	}

	// A pack is named by its content (sha1 in the index, written by the packaging): builds and
	// flavours with the same file use one copy. Without a sha1 the build id stands for it.
	function keyFor(pack) {
		return (pack.sha1 || buildId()) + "-" + (variant === "lite" ? "lite-" : "") + pack.name;
	}

	// A shared browser lock for each pack this page uses, held until the page is gone: the
	// cleanup of another tab leaves such a pack alone. Browsers without locks behave as before.
	function locks() {
		return typeof navigator !== "undefined" && navigator.locks && navigator.locks.request ? navigator.locks : null;
	}
	function lockName(key) {
		return STORE_DIR + "/" + key;
	}
	function holdPack(key) {
		return new Promise(function (resolve) {
			if (!locks()) { resolve(); return; }
			try {
				locks().request(lockName(key), { mode: "shared" }, function () {
					resolve();
					return new Promise(function () {}); // never released by the page itself
				}).catch(function (e) { warn("no lock for " + key + ": " + e); resolve(); });
			} catch (e) { warn("no lock for " + key + ": " + e); resolve(); }
		});
	}
	// remove() only if no open page uses the pack
	async function removeUnused(key, remove) {
		if (!locks()) { await remove(); return; }
		await locks().request(lockName(key), { ifAvailable: true }, async function (lock) {
			if (lock) await remove(); else log("in use by another tab, kept: " + key);
		});
	}

	// Copies staged by earlier builds are never read again and would fill the quota.
	var purgePromise = null;
	function purgeOldBuilds(root) {
		if (purgePromise) return purgePromise;
		purgePromise = (async function () {
			if (buildId() === "dev") return;
			var keep = Object.create(null), i;
			for (var n in packs) keep[keyFor(packs[n])] = true;
			try {
				if (root && root.keys) {
					var old = [];
					for await (var name of root.keys()) if (!keep[name.replace(/\.crswap$/, "")]) old.push(name);
					for (i = 0; i < old.length; ++i) {
						try {
							await removeUnused(old[i].replace(/\.crswap$/, ""), async function () {
								await root.removeEntry(old[i]);
								log("removed old-build pack " + old[i]);
							});
						} catch (e) {}
					}
				}
				var db = await idb();
				if (db) {
					var all = await new Promise(function (resolve) {
						var req = db.transaction(DB_STORE, "readonly").objectStore(DB_STORE).getAllKeys();
						req.onsuccess = function () { resolve(req.result.map(String)); };
						req.onerror = function () { resolve([]); };
					});
					var groups = Object.create(null); // <pack> and its chunks <pack>/<n>
					all.forEach(function (k) { var b = k.split("/")[0]; if (!keep[b]) (groups[b] = groups[b] || []).push(k); });
					for (var b in groups) {
						await removeUnused(b, function () {
							return new Promise(function (resolve) {
								var tx = db.transaction(DB_STORE, "readwrite"), store = tx.objectStore(DB_STORE);
								groups[b].forEach(function (k) { store.delete(k); });
								tx.oncomplete = tx.onabort = tx.onerror = function () { resolve(); };
							});
						});
					}
				}
			} catch (e) { warn("old-build cleanup failed: " + e); }
		})();
		return purgePromise;
	}

	// The bytes [start, end) of a staged pack, as a Blob. Only that range is touched.
	async function packSlice(pack, start, end) {
		if (pack.mode === "opfs") {
			if (!pack.fileObj) pack.fileObj = await pack.file.getFile();
			return pack.fileObj.slice(start, end);
		}
		if (pack.mode === "idb") {
			var first = Math.floor(start / CHUNK), last = Math.floor((end - 1) / CHUNK), parts = [];
			for (var i = first; i <= last; ++i) {
				var part = await idbGet(keyFor(pack) + "/" + i);
				if (!part) throw new Error("missing chunk " + i + " of " + pack.name);
				parts.push(part);
			}
			return new Blob(parts).slice(start - first * CHUNK, end - first * CHUNK);
		}
		if (pack.mode === "blob") return pack.blob.slice(start, end);
		throw new Error("pack not available: " + pack.name);
	}
	// All versions of one site share the folder of the packs, and each removes the packs of
	// the others when it starts. With two of them open the first one finds its pack gone:
	// then the entry comes from the server, or the pack is stored once more.
	async function packReadRange(pack, start, end) {
		try {
			return await (await packSlice(pack, start, end)).arrayBuffer();
		} catch (e) {
			warn("stored copy of " + pack.name + " cannot be read: " + e);
		}
		try {
			return await remoteRange(pack, start, end);
		} catch (e) {
			warn("" + e);
		}
		if (pack.ready) { // the first of several readers starts it, the others wait for it
			pack.ready = pack.failed = pack.stageStarted = false;
			pack.fileObj = pack.stagePromise = null;
			startStaging(pack, null);
		}
		if (!(await waitForStage(pack, 0))) throw new Error("pack unavailable: " + pack.name);
		return await (await packSlice(pack, start, end)).arrayBuffer();
	}
	function blobForRange(pack, start, end) {
		return packReadRange(pack, start, end).then(function (part) {
			// Read here, not by <audio>: only here a missing copy can be replaced.
			return new Blob([part], { type: "audio/ogg" });
		});
	}

	// ---- remote Range fallback (only used before/without local staging) ----

	async function remoteRange(pack, start, end) {
		if (pack.rangeUnsupported) throw new Error("server does not support Range for " + pack.name);
		var resp;
		try {
			resp = await fetch(pack.url, {
				headers: { Range: "bytes=" + start + "-" + (end - 1) },
				cache: "force-cache"
			});
		} catch (e) {
			throw new Error("range fetch network error for " + pack.name + ": " + e);
		}
		if (resp.status === 206) {
			var buf = await resp.arrayBuffer();
			if (buf.byteLength !== end - start) {
				throw new Error("short range response for " + pack.name + ": " + buf.byteLength + " != " + (end - start));
			}
			return buf;
		}
		if (resp.status === 200) {
			// Server ignored Range and started sending the whole pack. Never buffer a
			// 90-295 MB pack in JS memory: cancel and remember to wait for staging.
			pack.rangeUnsupported = true;
			try { if (resp.body && resp.body.cancel) resp.body.cancel(); } catch (e) {}
			throw new Error("server ignored Range for " + pack.name);
		}
		throw new Error("range fetch failed for " + pack.name + ": HTTP " + resp.status);
	}

	// ---- background staging -------------------------------------------------

	async function fetchPack(pack) {
		var resp = await fetch(pack.url, { cache: "force-cache" });
		if (!resp.ok) throw new Error("HTTP " + resp.status + " for " + pack.url);
		return resp;
	}

	function staged(pack, mode) {
		pack.mode = mode;
		pack.ready = true;
		log("pack ready: " + pack.name + " mode=" + mode + " size=" + pack.size + " variant=" + variant);
		return pack;
	}

	// Hand every chunk of the body to sink(), reading into one reused 1 MB buffer. The
	// default reader allocates an array per chunk, which left the whole download as
	// uncollected garbage in the page at the title screen. sink() must be done with the
	// view (copied it) when its promise resolves.
	async function pumpBody(resp, sink) {
		var reader, buf = null;
		try {
			reader = resp.body.getReader({ mode: "byob" });
			buf = new ArrayBuffer(CHUNK);
		} catch (e) {
			reader = resp.body.getReader();
		}
		try {
			for (;;) {
				var r = await (buf ? reader.read(new Uint8Array(buf)) : reader.read());
				if (r.done) break;
				await sink(r.value);
				if (buf) buf = r.value.buffer;
			}
		} catch (e) {
			try { await reader.cancel(); } catch (e1) {}
			throw e;
		}
	}

	async function stageOpfs(pack, root, resp, onProgress) {
		var key = keyFor(pack);
		var fh = await root.getFileHandle(key, { create: true });
		var w = null, loaded = 0;
		try {
			w = await fh.createWritable();
			await pumpBody(resp, async function (view) {
				await w.write(view);
				loaded += view.byteLength;
				if (onProgress) onProgress(loaded, pack.size);
			});
			if (loaded !== pack.size) throw new Error("staged size mismatch: " + loaded + " != " + pack.size);
			await w.close();
		} catch (e) {
			try { if (w) await w.abort(); } catch (e2) {}
			try { await root.removeEntry(key); } catch (e3) {}
			throw e;
		}
		pack.file = fh;
		return staged(pack, "opfs");
	}

	async function stageIdb(pack, resp, onProgress) {
		if (!(await idb())) throw new Error("IndexedDB unavailable");
		var key = keyFor(pack), n = 0, loaded = 0;
		// One chunk buffer for the whole download: put() copies it before resolving.
		var chunk = new Uint8Array(CHUNK), filled = 0;
		async function put(bytes) {
			if (!(await idbPut(key + "/" + n, bytes))) throw new Error("IndexedDB write failed (storage full?)");
			++n;
		}
		try {
			await pumpBody(resp, async function (view) {
				for (var at = 0; at < view.byteLength;) {
					var take = Math.min(CHUNK - filled, view.byteLength - at);
					chunk.set(view.subarray(at, at + take), filled);
					filled += take;
					at += take;
					if (filled === CHUNK) {
						await put(chunk);
						filled = 0;
					}
				}
				loaded += view.byteLength;
				if (onProgress) onProgress(loaded, pack.size);
			});
			if (filled) await put(chunk.slice(0, filled));
			if (loaded !== pack.size) throw new Error("downloaded size mismatch: " + loaded + " != " + pack.size);
			if (!(await idbPut(key, { size: loaded, chunk: CHUNK }))) throw new Error("IndexedDB write failed (storage full?)");
		} catch (e) {
			for (var i = 0; i < n; ++i) await idbDelete(key + "/" + i);
			throw e;
		}
		return staged(pack, "idb");
	}

	async function stageNowhere(pack) {
		var probe = await fetch(pack.url, { headers: { Range: "bytes=0-0" } });
		if (probe.status === 206) {
			await probe.arrayBuffer();
			pack.mode = "range";
			warn("no usable storage; " + pack.name + " is read per sound with Range requests");
			return pack;
		}
		try { await probe.body.cancel(); } catch (e) {}
		// Last resort: neither storage nor Range. A Blob is held by the browser, not by
		// the JS or Wasm heap.
		pack.blob = await (await fetchPack(pack)).blob();
		if (pack.blob.size !== pack.size) throw new Error("downloaded size mismatch for " + pack.name);
		warn("no usable storage and no Range support; " + pack.name + " is held as a browser Blob");
		return staged(pack, "blob");
	}

	async function stageOne(pack, onProgress) {
		if (pack.stagePromise) return pack.stagePromise;
		pack.stagePromise = (async function () {
			var key = keyFor(pack);
			if (!pack.held) { pack.held = true; await holdPack(key); }
			var root = await opfsRoot();
			await purgeOldBuilds(root);
			if (!locks()) return await stageLocked(pack, key, root, onProgress);
			return await locks().request(lockName(key) + "/store", function () {
				return stageLocked(pack, key, root, onProgress);
			});
		})().catch(function (e) {
			pack.failed = true;
			pack.failedAt = Date.now();
			warn("staging failed for " + pack.name + ": " + e);
			throw e;
		});
		return pack.stagePromise;
	}

	async function stageLocked(pack, key, root, onProgress) {
		// Reuse an existing staged copy (same content), but only if its size
		// matches the EPK index (guards against a partial write from a killed tab).
		if (root) {
			try {
				var fh = await root.getFileHandle(key);
				var f = await fh.getFile();
				if (f && f.size === pack.size) {
					pack.file = fh; pack.fileObj = f;
					log("reused OPFS " + pack.name + " (" + f.size + " B)");
					return staged(pack, "opfs");
				}
			} catch (e) { /* not staged yet */ }
		}
		var meta = await idbGet(key);
		if (meta && meta.size === pack.size && meta.chunk === CHUNK) {
			log("reused IndexedDB " + pack.name + " (" + meta.size + " B)");
			return staged(pack, "idb");
		}
		var full = false;
		// Older Safari has OPFS without createWritable: go straight to IndexedDB.
		if (root && typeof FileSystemFileHandle !== "undefined" && FileSystemFileHandle.prototype.createWritable) {
			var resp = await fetchPack(pack);
			try {
				return await stageOpfs(pack, root, resp, onProgress);
			} catch (e) {
				full = e && e.name === "QuotaExceededError";
				warn("OPFS write failed for " + pack.name + ": " + e);
			}
		}
		if (!full && (await idb())) {
			var resp2 = await fetchPack(pack);
			try {
				return await stageIdb(pack, resp2, onProgress);
			} catch (e) {
				warn("IndexedDB staging failed for " + pack.name + ": " + e);
			}
		}
		return await stageNowhere(pack);
	}

	function startStaging(pack, onProgress) {
		if (pack.stageStarted) return pack.stagePromise;
		pack.stageStarted = true;
		stageOne(pack, onProgress).catch(function () {});
		// allow retry later if the first attempt failed before any bytes existed
		return pack.stagePromise;
	}

	// A pack that could not be stored (no network) is tried again with the next sound, at most every 5 s.
	function revive(pack) {
		if (pack.ready || !pack.failed || Date.now() - pack.failedAt < 5000) return;
		pack.failed = pack.stageStarted = pack.rangeUnsupported = false;
		pack.stagePromise = null;
		startStaging(pack, null);
	}

	function waitForStage(pack, timeoutMs) {
		if (pack.ready) return Promise.resolve(true);
		if (!pack.stagePromise) return Promise.resolve(false);
		if (!(timeoutMs > 0)) {
			return pack.stagePromise.then(function () { return pack.ready; }, function () { return false; });
		}
		return new Promise(function (resolve) {
			var settled = false;
			var timer = setTimeout(function () {
				if (settled) return;
				settled = true; resolve(false);
			}, timeoutMs);
			pack.stagePromise.then(function () {
				if (settled) return;
				settled = true; clearTimeout(timer); resolve(pack.ready);
			}, function () {
				if (settled) return;
				settled = true; clearTimeout(timer); resolve(false);
			});
		});
	}

	function progressFor(pack) {
		return function (loaded, total) {
			try {
				if (window.__eaglerAssetDownloadProgress && total > 0) {
					window.__eaglerAssetDownloadProgress(pack.url, loaded);
				}
			} catch (e) {}
		};
	}

	// Build the in-memory path index for the audio packs described by assetsURI and
	// begin staging their bytes to OPFS/IndexedDB in the background.
	function configure(entriesJson) {
		var entries;
		try {
			entries = typeof entriesJson === "string" ? JSON.parse(entriesJson) : entriesJson;
		} catch (e) {
			warn("bad configure payload: " + e);
			return false;
		}
		if (!entries || !entries.length || !rawIndex()) return false;
		configured = true;
		var found = 0;
		for (var i = 0; i < entries.length; ++i) {
			var e = entries[i];
			var nm = basename(e && e.url);
			if (!/^(sounds|music)\.epk$/i.test(nm)) continue;
			var raw = rawIndex()[nm];
			if (!raw || !raw.entries) {
				warn("no index for " + nm + " (epk-index.js missing this pack)");
				continue;
			}
			var pack = {
				name: nm,
				url: e.url,
				path: e.path || "",
				kind: /music/i.test(nm) ? "music" : "sounds",
				size: Number(raw.size) || 0,
				sha1: /^[0-9a-f]{40}$/.test(raw.sha1) ? raw.sha1 : "",
				entries: raw.entries,
				mode: null, ready: false, failed: false, stageStarted: false,
				stagePromise: null, file: null, fileObj: null, blob: null,
				rangeUnsupported: false
			};
			packs[nm] = pack;
			var prefix = pack.path ? (pack.path.endsWith("/") ? pack.path : pack.path + "/") : "";
			var list = raw.entries;
			for (var j = 0; j < list.length; ++j) {
				var ent = list[j];
				var full = prefix + ent[0];
				if (!index[full]) {
					index[full] = { pack: nm, offset: ent[1], len: ent[2] };
					++indexCount;
				}
			}
			++found;
		}
		if (!found) return false;
		// Start staging in the background (sounds first so effects win any bandwidth
		// contention, music right after; both are streams to disk, not JS buffers).
		var soundPacks = [], musicPacks = [];
		for (var k in packs) (packs[k].kind === "sounds" ? soundPacks : musicPacks).push(packs[k]);
		for (var s = 0; s < soundPacks.length; ++s) {
			startStaging(soundPacks[s], progressFor(soundPacks[s]));
		}
		for (var m = 0; m < musicPacks.length; ++m) {
			// Do not await: music staging runs while the title screen is up.
			startStaging(musicPacks[m], progressFor(musicPacks[m]));
		}
		log("configured: " + indexCount + " audio entries indexed; staging " + soundPacks.length
			+ " sounds + " + musicPacks.length + " music pack(s)");
		return true;
	}

	// ---- public API ---------------------------------------------------------

	function streamUrlLocal(pack, ent, cb) {
		blobForRange(pack, ent.offset, ent.offset + ent.len).then(function (blob) {
			var url = URL.createObjectURL(blob);
			urls[url] = true;
			cb(url);
		}).catch(function (e) {
			warn("local stream failed " + pack.name + ": " + e);
			cb(null);
		});
	}

	function streamUrlRemote(pack, ent, cb, onRemoteFail) {
		remoteRange(pack, ent.offset, ent.offset + ent.len).then(function (buf) {
			var url = URL.createObjectURL(new Blob([buf], { type: "audio/ogg" }));
			urls[url] = true;
			cb(url);
		}).catch(function (e) {
			if (onRemoteFail) onRemoteFail(e); else cb(null);
		});
	}

	var api = {
		isIndexed: function () {
			return !!(configured && indexCount > 0);
		},
		configure: configure,
		has: function (path) {
			return !!index[path];
		},
		paths: function () {
			return Object.keys(index);
		},
		read: function (path, cb) {
			var ent = index[path];
			if (!ent) { cb(null); return; }
			var pack = packs[ent.pack];
			if (!pack) { cb(null); return; }
			revive(pack);
			function local() {
				return packReadRange(pack, ent.offset, ent.offset + ent.len);
			}
			function remote() {
				return remoteRange(pack, ent.offset, ent.offset + ent.len);
			}
			function finish(promise) {
				promise.then(function (buf) { cb(buf); }).catch(function (e) {
					warn("read failed " + path + ": " + e);
					cb(null);
				});
			}
			if (pack.ready) { finish(local()); return; }
			if (pack.stagePromise && !pack.failed) {
				// Small entry: try a direct Range read now so first-play sounds do not
				// wait for the whole pack, then fall back to waiting for staging.
				remote().then(function (buf) {
					cb(buf);
				}).catch(function () {
					finish(waitForStage(pack, 0).then(function (ok) {
						if (!ok) throw new Error("pack unavailable: " + pack.name);
						return local();
					}));
				});
				return;
			}
			finish(remote());
		},
		streamUrl: function (path, cb) {
			var ent = index[path];
			if (!ent) { cb(null); return; }
			var pack = packs[ent.pack];
			if (!pack) { cb(null); return; }
			revive(pack);
			var called = false;
			function ok(url) { if (called) return; called = true; cb(url); }
			if (pack.ready) {
				blobForRange(pack, ent.offset, ent.offset + ent.len).then(function (blob) {
					var url = URL.createObjectURL(blob);
					urls[url] = true;
					ok(url);
				}).catch(function (e) {
					warn("local streamUrl failed " + path + ": " + e);
					ok(null);
				});
				return;
			}
			function remoteOrWait() {
				streamUrlRemote(pack, ent, ok, function () {
					// Range unavailable/failed: wait for the background staging.
					if (pack.stagePromise) {
						waitForStage(pack, 0).then(function (ready) {
							if (!ready) { ok(null); return; }
							blobForRange(pack, ent.offset, ent.offset + ent.len).then(function (blob) {
								var url = URL.createObjectURL(blob);
								urls[url] = true;
								ok(url);
							}).catch(function (e) {
								warn("streamUrl after stage failed " + path + ": " + e);
								ok(null);
							});
						});
					} else {
						ok(null);
					}
				});
			}
			if (pack.stagePromise && !pack.failed) {
				// Try a quick direct Range fetch of just this track first (music starts
				// long before the 295 MB pack may finish on a slow link); if the server
				// ignores Range, wait for staging.
				if (pack.rangeUnsupported) {
					waitForStage(pack, 0).then(function (ready) {
						if (!ready) { ok(null); return; }
						blobForRange(pack, ent.offset, ent.offset + ent.len).then(function (blob) {
							var url = URL.createObjectURL(blob);
							urls[url] = true;
							ok(url);
						}).catch(function () { ok(null); });
					});
				} else {
					remoteOrWait();
				}
			} else {
				streamUrlRemote(pack, ent, ok, null);
			}
		},
		releaseUrl: function (url) {
			if (!url || !urls[url]) return;
			delete urls[url];
			try { URL.revokeObjectURL(url); } catch (e) {}
		},
		stats: function () {
			var out = { build: buildId(), variant: variant, configured: configured, indexEntries: indexCount, packs: {} };
			for (var k in packs) {
				var p = packs[k];
				out.packs[k] = {
					mode: p.mode, size: p.size, ready: p.ready, failed: p.failed,
					rangeUnsupported: p.rangeUnsupported,
					kind: p.kind, entries: p.entries ? p.entries.length : 0
				};
			}
			return out;
		},
		_build: function () { return buildId(); }
	};
	window.__eaglerEpkStore = api;

})();
}
// The game folder: MirrorFilesystem keeps the files in memory, this keeps the database behind it up to date. Used by the page and by the server's worker.
self.__eaglerMirror = {
	open: function (name, world, cb) {
		var rq;
		try { rq = indexedDB.open(name); } catch (e) { return cb({ error: e }); }
		rq.onupgradeneeded = function () { rq.result.createObjectStore("filesystem"); };
		rq.onblocked = function () { cb({ error: "locked" }); };
		rq.onerror = function () { cb({ error: rq.error || "unknown" }); };
		rq.onsuccess = function () { cb({ db: rq.result, world: world ? world + "/" : null, dirty: new Map(), ready: new Map(), hold: !!world, writing: false, timer: 0, tries: 0, waiting: [] }); };
	},
	// all: with the contents of a world that is not open here; its data packs always, the page reads them before the world opens
	load: function (m, folder, all, cb) {
		var tx = m.db.transaction("filesystem", "readonly"), s = tx.objectStore("filesystem"), r = { keys: [], data: [] };
		var keys = s.getAllKeys(folder ? IDBKeyRange.bound(folder + "/", folder + "/\uffff") : null);
		keys.onsuccess = function () {
			r.keys = keys.result.filter(function (k) { return typeof k === "string"; });
			r.keys.forEach(function (k, i) {
				if (!all && (k.startsWith("backups/") || k.startsWith("saves/") && k.split("/").length > 3 && k.split("/")[2] !== "datapacks" && !(m.world && k.startsWith(m.world)))) return;
				var g = s.get(k);
				g.onsuccess = function () { r.data[i] = g.result ? g.result.data : null; };
			});
		};
		tx.oncomplete = function () { cb(r); };
		tx.onabort = function () { cb({ error: tx.error || "aborted" }); };
	},
	put: function (m, path, data) {
		m.dirty.set(path, data);
		if (!m.hold && !m.timer) m.timer = setTimeout(function () { m.timer = 0; self.__eaglerMirror.commit(m); }, 0);
	},
	// Everything put since the last commit goes to the database together. The server's worker commits only whole snapshots of the world (hold).
	commit: function (m, cb) {
		m.dirty.forEach(function (v, k) { m.ready.set(k, v); });
		m.dirty = new Map();
		if (cb) m.waiting.push(cb);
		self.__eaglerMirror.flush(m);
	},
	flush: function (m) {
		if (m.writing) return;
		var w = m.waiting;
		if (!m.ready.size) { m.waiting = []; return w.forEach(function (f) { f({ ok: true }); }); }
		var d = m.ready, done = false;
		function end(e) {
			if (done) return;
			done = true;
			m.writing = false;
			if (e) {
				console.error("[storage] could not save " + d.size + " files: " + e);
				d.forEach(function (v, k) { if (!m.ready.has(k)) m.ready.set(k, v); });
				if (++m.tries % 3) return void setTimeout(function () { self.__eaglerMirror.flush(m); }, 500);
				m.waiting = [];
				return w.forEach(function (f) { f({ ok: false }); }); // the files stay in the queue and are tried again with the next write
			}
			m.tries = 0;
			self.__eaglerMirror.flush(m);
		}
		m.ready = new Map();
		m.writing = true;
		try {
			var tx = m.db.transaction("filesystem", "readwrite"), s = tx.objectStore("filesystem");
			tx.oncomplete = function () { end(null); };
			tx.onabort = function () { end(tx.error || "aborted"); };
			d.forEach(function (v, k) { v ? s.put({ path: k, data: v.buffer }, k) : s.delete(k); });
		} catch (e) { end(e); }
	},
	sync: function (m, cb) { self.__eaglerMirror.commit(m, cb); }
};
// Export and import of worlds, the same file in every port from 1.13.2 on. It works on the browser's database directly, file by file, so that a large
// world is never in memory as a whole. The game's screens start it and ask for its state (WorldIO.java). Our storage has one file per chunk,
// <region|entities|poi>/c.<x>.<z>.dat (zlib); a normal Minecraft world has region files; the EPK files of 1.12.2 and older have level<dimension>/<12 hex digits>.dat (gzip).
(function () {
	"use strict";
	const MB = 1048576, STORE = "filesystem";
	const LIMIT = { entries: 400000, file: 512 * MB, nbt: 64 * MB, total: 4000 * MB, path: 400, depth: 512 };
	const REGION = /^((?:.*\/)?(?:region|entities|poi)\/)r\.(-?\d{1,7})\.(-?\d{1,7})\.mca$/;
	const CHUNK = /^((?:.*\/)?(?:region|entities|poi)\/)c\.(-?\d{1,8})\.(-?\d{1,8})\.dat$/;
	const EXTERNAL = /^(?:.*\/)?(?:region|entities|poi)\/c\.-?\d+\.-?\d+\.mcc$/;
	const OLD_CHUNK = /^level(-?\d{1,6})\/([0-9A-F]{12})\.dat$/;
	/** A player's file from 1.7.6 on. */
	const PLAYER = /^playerdata\/([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.dat(?:_old)?$/;
	const OLD_PLAYER = /^(advancements|stats|player)\/([A-Za-z0-9_]{1,16})\.(json|dat)$/;
	const SKIP = /^(session\.lock|level\.dat_mcr|worlds_list\.txt)$|\.mcr$/;

	/** Its message is for the player. */
	class Refused extends Error { }
	class Cancelled extends Error { }
	const refuse = s => { throw new Refused(s); };
	const CUT = "The file is damaged or not complete.";

	// ---- bytes

	const TABLE = new Uint32Array(256).map((_, n) => { for (let k = 0; k < 8; ++k) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n; });
	function crc32(b) {
		let c = -1;
		for (let i = 0, n = b.length; i < n; ++i) c = TABLE[(c ^ b[i]) & 255] ^ c >>> 8;
		return ~c >>> 0;
	}
	function adler32(b) {
		let x = 1, y = 0;
		for (let i = 0, n = b.length; i < n;) {
			const e = Math.min(n, i + 3800);
			for (; i < e; ++i) y += x += b[i];
			x %= 65521;
			y %= 65521;
		}
		return (y * 65536 + x) >>> 0;
	}
	/** Ours from 1.13.2 on know a player by the id that Java makes from the name (UUID.nameUUIDFromBytes, a MD5). */
	function playerId(name) {
		const t = utf8("OfflinePlayer:" + name), n = t.length + 72 >> 6, b = new Uint8Array(n * 64), v = view(b), h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];
		const turn = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21];
		b.set(t);
		b[t.length] = 128;
		v.setUint32(n * 64 - 8, t.length * 8, true);
		for (let k = 0; k < n; ++k) {
			let [x, y, z, w] = h;
			for (let i = 0; i < 64; ++i) {
				const r = i >> 4, f = r === 0 ? y & z | ~y & w : r === 1 ? w & y | ~w & z : r === 2 ? y ^ z ^ w : z ^ (y | ~w), at = r === 0 ? i : r === 1 ? 5 * i + 1 & 15 : r === 2 ? 3 * i + 5 & 15 : 7 * i & 15;
				const q = x + f + Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) + v.getUint32(k * 64 + at * 4, true) | 0, s = turn[r * 4 + (i & 3)];
				[x, y, z, w] = [w, y + (q << s | q >>> 32 - s) | 0, y, z];
			}
			[x, y, z, w].forEach((q, i) => h[i] = h[i] + q | 0);
		}
		const o = new Uint8Array(16);
		h.forEach((q, i) => view(o).setInt32(i * 4, q, true));
		o[6] = o[6] & 15 | 48;
		o[8] = o[8] & 63 | 128;
		return [...o].map((q, i) => (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + q.toString(16).padStart(2, "0")).join("");
	}
	const view = b => new DataView(b.buffer, b.byteOffset, b.byteLength);
	const utf8 = s => new TextEncoder().encode(s);
	function concat(parts, size) {
		if (parts.length === 1) return parts[0];
		const out = new Uint8Array(size);
		let p = 0;
		for (const q of parts) { out.set(q, p); p += q.length; }
		return out;
	}
	async function pipe(b, transform, max) {
		const w = transform.writable.getWriter(), r = transform.readable.getReader(), parts = [];
		w.write(b).catch(() => { });
		w.close().catch(() => { });
		let size = 0;
		for (;;) {
			const q = await r.read();
			if (q.done) return concat(parts, size);
			if ((size += q.value.length) > max) {
				r.cancel().catch(() => { });
				refuse("The file holds more data than it says. It was not imported.");
			}
			parts.push(q.value);
		}
	}
	const inflate = (b, format, max) => pipe(b, new DecompressionStream(format), max);
	const deflate = b => pipe(b, new CompressionStream("deflate"), Infinity);

	/** The compressed data of a gzip file, without head and end. */
	function gzipBody(b) {
		if (b.length < 18 || b[0] !== 31 || b[1] !== 139 || b[2] !== 8) throw new Error("no gzip");
		let p = 10;
		if (b[3] & 4) p += 2 + b[p] + b[p + 1] * 256;
		if (b[3] & 8) while (b[p++]);
		if (b[3] & 16) while (b[p++]);
		if (b[3] & 2) p += 2;
		return b.subarray(p, b.length - 8);
	}
	function zlibOf(body, plain) {
		const out = new Uint8Array(body.length + 6);
		out[0] = 0x78;
		out[1] = 1;
		out.set(body, 2);
		view(out).setUint32(body.length + 2, adler32(plain));
		return out;
	}
	/** The LZ4 blocks of lz4-java, which Minecraft writes from 1.20.5 on if a server is set so. */
	function lz4(b, max) {
		const parts = [], v = view(b);
		let p = 0, size = 0;
		while (p < b.length) {
			if (String.fromCharCode(...b.subarray(p, p + 8)) !== "LZ4Block") throw new Error("no LZ4");
			const method = b[p + 8] & 0xF0, packed = v.getInt32(p + 9, true), plain = v.getInt32(p + 13, true);
			p += 21;
			if (plain === 0) break;
			if (packed < 0 || plain < 0 || p + packed > b.length || (size += plain) > max) throw new Error("LZ4 size");
			if (method === 0x10) {
				if (packed !== plain) throw new Error("LZ4 size");
				parts.push(b.subarray(p, p + packed));
			} else if (method === 0x20) {
				const out = new Uint8Array(plain), end = p + packed;
				let i = p, o = 0;
				const more = n => { if (n === 15) { let q; do n += q = b[i++]; while (q === 255 && i < end); } return n; };
				while (i < end) {
					const t = b[i++], lit = more(t >> 4);
					if (i + lit > end || o + lit > plain) throw new Error("LZ4 literals");
					out.set(b.subarray(i, i + lit), o);
					i += lit;
					o += lit;
					if (i >= end) break;
					const back = b[i] | b[i + 1] << 8;
					i += 2;
					const len = more(t & 15) + 4;
					if (!back || back > o || o + len > plain) throw new Error("LZ4 match");
					for (let k = 0; k < len; ++k, ++o) out[o] = out[o - back];
				}
				if (o !== plain) throw new Error("LZ4 end");
				parts.push(out);
			} else throw new Error("LZ4 method");
			p += packed;
		}
		return concat(parts, parts.reduce((n, q) => n + q.length, 0));
	}

	// ---- NBT: goes through the whole tag, so that a broken one is noticed, and notes where single values are

	const SIZES = [0, 1, 2, 4, 8, 4, 8];
	/** Values of compounds in compounds down to the given depth: "Data/LevelName" -> { type, at, end, value }. */
	function nbt(b, depth) {
		const v = view(b), found = Object.create(null);
		let p = 0;
		const text = () => { const n = v.getUint16(p); p += 2 + n; if (p > b.length) throw new Error("NBT ends"); return readName(b.subarray(p - n, p)); };
		function skip(type, path, level) {
			if (level > LIMIT.depth) throw new Error("NBT too deep");
			const at = p;
			if (type > 0 && type < 7) {
				if (path !== null) found[path] = { type, at, end: at + SIZES[type], value: type === 1 ? v.getInt8(p) : type === 2 ? v.getInt16(p) : type === 3 ? v.getInt32(p) : type === 4 ? Number(v.getBigInt64(p)) : type === 5 ? v.getFloat32(p) : v.getFloat64(p) };
				p += SIZES[type];
			} else if (type === 8) {
				const n = v.getUint16(p);
				p += 2 + n;
				if (path !== null && p <= b.length) found[path] = { type, at, end: p, value: readName(b.subarray(at + 2, p)) };
			} else if (type === 7 || type === 11 || type === 12) {
				const n = v.getInt32(p);
				if (n < 0) throw new Error("NBT array");
				p += 4 + n * (type === 7 ? 1 : type === 11 ? 4 : 8);
				if (type === 11 && n === 4 && path !== null && p <= b.length) found[path] = { type, at, end: p, value: null };
			} else if (type === 9) {
				const of = b[p], n = v.getInt32(p + 1);
				p += 5;
				if (path !== null) found[path] = { type, at, end: p, value: n };
				if (n > 0) {
					if (of === 0 || of > 12) throw new Error("NBT list");
					if (of < 7) p += n * SIZES[of]; else for (let i = 0; i < n; ++i) skip(of, null, level + 1);
				}
			} else if (type === 10) {
				if (path !== null) found[path] = { type, at, end: at, value: null };
				for (;;) {
					if (p >= b.length) throw new Error("NBT ends");
					const t = b[p++];
					if (t === 0) break;
					if (path !== null && level < depth) {
						const n = text();
						skip(t, path ? path + "/" + n : n, level + 1);
					} else {
						p += 2 + v.getUint16(p);
						skip(t, null, level + 1);
					}
				}
			} else throw new Error("NBT type " + type);
			if (p > b.length) throw new Error("NBT ends");
		}
		if (b.length < 4 || b[p++] !== 10) throw new Error("NBT: no compound");
		text();
		skip(10, "", 0);
		return found;
	}
	// Java's own UTF-8: a null is two bytes, letters beyond 65535 are two times three
	function readName(b) {
		let s = "";
		for (let i = 0; i < b.length;) {
			const c = b[i++];
			s += String.fromCharCode(c < 128 ? c : c < 224 ? (c & 31) << 6 | b[i++] & 63 : (c & 15) << 12 | (b[i++] & 63) << 6 | b[i++] & 63);
		}
		return s;
	}
	function writeName(s) {
		const o = [];
		for (let i = 0; i < s.length; ++i) {
			const c = s.charCodeAt(i);
			if (c && c < 128) o.push(c); else if (c < 2048) o.push(192 | c >> 6, 128 | c & 63); else o.push(224 | c >> 12, 128 | c >> 6 & 63, 128 | c & 63);
		}
		return Uint8Array.from([o.length >> 8, o.length & 255, ...o]);
	}

	/** level.dat: what is in it, or an error. */
	async function readLevel(b) {
		const plain = await inflate(b, "gzip", LIMIT.nbt), f = nbt(plain, 3), get = k => f["Data/" + k] ? f["Data/" + k].value : null;
		if (!f.Data || f.Data.type !== 10) throw new Error("no Data");
		return { plain, fields: f, name: get("LevelName"), dataVersion: typeof get("DataVersion") === "number" ? get("DataVersion") : 0, version: get("Version/Name") };
	}
	/** level.dat with another name and today's date, everything else byte for byte the same. */
	async function renameLevel(level, name) {
		const put = [], f = level.fields, at = f.Data.at, b = level.plain;
		const n = writeName(name), t = new Uint8Array(8);
		view(t).setBigInt64(0, BigInt(Date.now()));
		const set = (key, type, value) => {
			const old = f["Data/" + key];
			if (old && old.type === type) put.push([old.at, old.end, value]);
			else if (!old) put.push([at, at, concat([Uint8Array.of(type), writeName(key), value], 1 + 2 + key.length + value.length)]);
		};
		set("LevelName", 8, n);
		set("LastPlayed", 4, t);
		put.sort((x, y) => x[0] - y[0]);
		const parts = [];
		let p = 0;
		for (const [from, to, value] of put) { parts.push(b.subarray(p, from), value); p = to; }
		parts.push(b.subarray(p));
		return pipe(concat(parts, parts.reduce((s, q) => s + q.length, 0)), new CompressionStream("gzip"), Infinity);
	}

	// ---- database

	const ask = rq => new Promise((ok, no) => { rq.onsuccess = () => ok(rq.result); rq.onerror = () => no(rq.error); });
	const range = folder => IDBKeyRange.bound(folder + "/", folder + "/\uffff");
	async function openDb(name) {
		const rq = indexedDB.open(name);
		rq.onupgradeneeded = () => rq.result.createObjectStore(STORE);
		return ask(rq);
	}
	const keysOf = (db, folder) => ask(db.transaction(STORE).objectStore(STORE).getAllKeys(range(folder)));
	async function read(db, keys) {
		const s = db.transaction(STORE).objectStore(STORE);
		const rows = await Promise.all(keys.map(k => ask(s.get(k))));
		return rows.map((r, i) => r && r.data ? new Uint8Array(r.data) : refuse("A part of the world is missing in the browser's storage: " + keys[i]));
	}
	function change(db, action) {
		return new Promise((ok, no) => {
			const tx = db.transaction(STORE, "readwrite");
			tx.oncomplete = () => ok();
			tx.onabort = () => no(tx.error || new Error("aborted"));
			action(tx.objectStore(STORE));
		});
	}
	const remove = (db, folder) => change(db, s => s.delete(range(folder)));
	/** Collects files and stores a few megabytes at a time. */
	class Writer {
		constructor(db, folder) { this.db = db; this.folder = folder; this.list = []; this.size = 0; this.total = 0; }
		async put(path, b) {
			this.list.push([this.folder + "/" + path, b.byteLength === b.buffer.byteLength ? b.buffer : b.slice().buffer]);
			this.size += b.length;
			if ((this.total += b.length) > LIMIT.total) refuse("This world is too large for the browser.");
			if (this.size > 4 * MB || this.list.length >= 512) await this.flush();
		}
		async flush() {
			const l = this.list;
			this.list = [];
			this.size = 0;
			if (l.length) await change(this.db, s => l.forEach(([path, data]) => s.put({ path, data }, path)));
		}
	}

	// ---- one job at a time; the screens look at this

	const io = { cfg: null, phase: "idle", text: "", done: 0, total: 0, name: "", folder: "", notes: "", source: null, stop: false, job: 0 };
	const step = n => { io.done += n; if (io.stop) throw new Cancelled(); };
	function run(phase, action) {
		const job = ++io.job;
		Object.assign(io, { phase, text: "", done: 0, total: 0, notes: "", stop: false });
		return action().then(p => { if (io.job === job) io.phase = p; }, e => {
			if (io.job !== job) return;
			io.source = null;
			if (e instanceof Cancelled) return void (io.phase = "idle");
			console.error("[worlds] " + phase + ": " + (e && e.stack || e));
			io.text = e instanceof Refused ? e.message : e && e.name === "QuotaExceededError" ? "The browser's storage is full. Nothing was imported." : "It did not work: " + (e && e.message || e);
			io.phase = "error";
		});
	}
	const lock = (name, action) => typeof navigator !== "undefined" && navigator.locks ? navigator.locks.request(name, { ifAvailable: true }, l => l ? action() : false) : action();

	// ---- reading archives. A source has files() (path, size, get) and is read twice: first to check everything, then to store it.

	/** A path inside the archive, or a refusal: nothing may point outside of the world's folder. */
	function cleanPath(name) {
		let s = name.replace(/\\/g, "/").replace(/^(\.\/)+/, "");
		if (!s || s.length > LIMIT.path || s.startsWith("/") || /[\u0000-\u001f\uffff]/.test(s) || /^[A-Za-z]:/.test(s) || s.split("/").some(p => !p || p === "." || p === ".."))
			refuse("The file contains a file name that is not allowed. It was not imported.");
		return s;
	}
	const slice = async (file, from, size) => {
		if (from < 0 || from + size > file.size) refuse(CUT);
		return new Uint8Array(await file.slice(from, from + size).arrayBuffer());
	};

	async function zipSource(file) {
		const tail = await slice(file, Math.max(0, file.size - 65557), Math.min(file.size, 65557)), t = view(tail);
		let e = tail.length - 22;
		while (e >= 0 && t.getUint32(e, true) !== 0x06054b50) --e;
		if (e < 0) refuse(CUT);
		let count = t.getUint16(e + 10, true), size = t.getUint32(e + 12, true), from = t.getUint32(e + 16, true);
		if ((count === 0xFFFF || size === 0xFFFFFFFF || from === 0xFFFFFFFF) && e >= 20 && t.getUint32(e - 20, true) === 0x07064b50) {
			const z = view(await slice(file, Number(t.getBigUint64(e - 12, true)), 56));
			if (z.getUint32(0, true) !== 0x06064b50) refuse(CUT);
			count = Number(z.getBigUint64(32, true));
			size = Number(z.getBigUint64(40, true));
			from = Number(z.getBigUint64(48, true));
		}
		if (count > LIMIT.entries || size > 128 * MB) refuse("The file contains too many files.");
		const d = await slice(file, from, size), v = view(d), all = [], names = new Set();
		let p = 0, total = 0;
		for (let i = 0; i < count; ++i) {
			if (p + 46 > size || v.getUint32(p, true) !== 0x02014b50) refuse(CUT);
			const n = v.getUint16(p + 28, true), x = v.getUint16(p + 30, true), next = p + 46 + n + x + v.getUint16(p + 32, true);
			if (next > size) refuse(CUT);
			const f = { path: new TextDecoder().decode(d.subarray(p + 46, p + 46 + n)), flags: v.getUint16(p + 8, true), method: v.getUint16(p + 10, true), crc: v.getUint32(p + 16, true), packed: v.getUint32(p + 20, true), size: v.getUint32(p + 24, true), from: v.getUint32(p + 42, true) };
			for (let q = p + 46 + n, end = q + x; q + 4 <= end;) { // zip64
				const id = v.getUint16(q, true), len = v.getUint16(q + 2, true);
				if (q + 4 + len > end) break;
				if (id === 1) {
					let r = q + 4;
					for (const k of ["size", "packed", "from"]) if (f[k] === 0xFFFFFFFF && r + 8 <= q + 4 + len) { f[k] = Number(v.getBigUint64(r, true)); r += 8; }
				}
				q += 4 + len;
			}
			p = next;
			if (/[\/\\]$/.test(f.path) && !f.size) { cleanPath(f.path.replace(/[\/\\]+$/, "") || "/"); continue; }
			f.path = cleanPath(f.path);
			if (f.path.startsWith("__MACOSX/") || /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/.test(f.path)) continue;
			if (f.flags & 1) refuse("The file is protected with a password.");
			if (f.method !== 0 && f.method !== 8) refuse("The file is packed in a way that is not supported. Pack it as a normal zip file.");
			if (names.has(f.path)) refuse(CUT);
			names.add(f.path);
			if (f.size > LIMIT.file || (total += f.size) > LIMIT.total) refuse("The file is too large to import: it would unpack to more than the browser can hold.");
			f.get = async () => {
				const h = view(await slice(file, f.from, 30));
				if (h.getUint32(0, true) !== 0x04034b50) refuse(CUT);
				const raw = await slice(file, f.from + 30 + h.getUint16(26, true) + h.getUint16(28, true), f.packed);
				let b;
				try { b = f.method ? await inflate(raw, "deflate-raw", f.size) : raw; } catch (e) { if (e instanceof Refused) throw e; refuse(CUT); }
				if (b.length !== f.size || crc32(b) !== f.crc) refuse(CUT);
				return b;
			};
			all.push(f);
		}
		// the world is where level.dat is, not deeper than necessary
		const depth = s => s.split("/").length, roots = all.filter(f => /(^|\/)level\.dat(_old)?$/.test(f.path)).map(f => f.path.replace(/level\.dat(_old)?$/, ""));
		if (!roots.length) refuse("There is no Minecraft world in this file (no level.dat).");
		const least = Math.min(...roots.map(depth)), at = [...new Set(roots.filter(r => depth(r) === least))];
		if (at.length > 1) refuse("There are " + at.length + " worlds in this file. Pack one of them alone.");
		const inside = all.filter(f => f.path.startsWith(at[0]));
		inside.forEach(f => f.path = f.path.slice(at[0].length));
		return { kind: "zip", files: async function* () { yield* inside; }, find: path => inside.find(f => f.path === path) };
	}

	/** Reads on through a file without keeping more than a piece of it. */
	class BlobReader {
		constructor(file, at) { this.file = file; this.at = at; this.part = new Uint8Array(0); this.p = 0; }
		async need(n) {
			if (this.p + n > this.part.length) {
				this.part = await slice(this.file, this.at + this.p, Math.max(n, Math.min(MB, this.file.size - this.at - this.p)));
				this.at += this.p;
				this.p = 0;
			}
			return this.part.subarray(this.p, this.p += n);
		}
		async skip(n) { this.p += n; if (this.at + this.p > this.file.size) refuse(CUT); }
	}
	class StreamReader {
		constructor(stream) { this.r = stream.getReader(); this.parts = []; this.have = 0; this.sum = 0; }
		async need(n) {
			while (this.have < n) {
				let q;
				try { q = await this.r.read(); } catch (e) { refuse(CUT); }
				if (q.done) refuse(CUT);
				if ((this.sum += q.value.length) > LIMIT.total) refuse("The file is too large to import: it would unpack to more than the browser can hold.");
				this.parts.push(q.value);
				this.have += q.value.length;
			}
			const out = new Uint8Array(n);
			for (let p = 0; p < n;) {
				const q = this.parts[0], k = Math.min(q.length, n - p);
				out.set(q.subarray(0, k), p);
				p += k;
				if (k === q.length) this.parts.shift(); else this.parts[0] = q.subarray(k);
			}
			this.have -= n;
			return out;
		}
		async skip(n) { while (n > 0) { const k = Math.min(n, 65536); await this.need(k); n -= k; } }
	}
	async function epkSource(file) {
		const text = b => String.fromCharCode(...b), h = new BlobReader(file, 8);
		if (!/^ver2\./.test(text(await h.need((await h.need(1))[0])))) refuse("This kind of EPK file is not supported.");
		await h.skip((await h.need(1))[0]);
		await h.skip(view(await h.need(2)).getUint16(0));
		await h.skip(8);
		const count = view(await h.need(4)).getUint32(0), pack = text(await h.need(1)), from = h.at + h.p;
		if (count > LIMIT.entries) refuse("The file contains too many files.");
		if (pack !== "0" && pack !== "G" && pack !== "Z") refuse("This kind of EPK file is not supported.");
		// what follows the compressed part is the end mark
		const end = await slice(file, file.size - 8, 8);
		if (text(end) !== ":::YEE:>") refuse(CUT);
		const source = { kind: "epk", type: null };
		source.files = async function* () {
			const r = pack === "0" ? new BlobReader(file, from) : new StreamReader(file.slice(from, file.size - 8).stream().pipeThrough(new DecompressionStream(pack === "G" ? "gzip" : "deflate")));
			const names = new Set();
			for (let i = 0; ; ++i) {
				const tag = text(await r.need(4));
				if (tag === "END$") { if (i !== count) refuse(CUT); return; }
				if (tag !== "HEAD" && tag !== "FILE" || i >= count) refuse(CUT);
				const name = new TextDecoder().decode(await r.need((await r.need(1))[0])), size = view(await r.need(4)).getUint32(0);
				if (tag === "HEAD") {
					if (size > 65536) refuse(CUT);
					const value = text(await r.need(size));
					if (text(await r.need(1)) !== ">") refuse(CUT);
					if (name === "file-type") source.type = value;
					if (i === 0 && (name !== "file-type" || !/^epk\/world\d+$/.test(value))) refuse("There is no Minecraft world in this EPK file.");
					continue;
				}
				if (i === 0) refuse("There is no Minecraft world in this EPK file.");
				if (size < 5) refuse(CUT);
				if (size > LIMIT.file) refuse("The file is too large to import: it would unpack to more than the browser can hold.");
				const f = { path: cleanPath(name), size: size - 5 };
				if (names.has(f.path)) refuse(CUT);
				names.add(f.path);
				let taken = false;
				f.get = async () => {
					taken = true;
					const crc = view(await r.need(4)).getUint32(0), b = (await r.need(size - 5)).slice();
					if (crc32(b) !== crc || text(await r.need(1)) !== ":") refuse(CUT);
					return b;
				};
				yield f;
				if (!taken) await r.skip(size);
				if (text(await r.need(1)) !== ">") refuse(CUT);
			}
		};
		return source;
	}

	// ---- import

	/** Looks at the file: which world, which version, whether this version of the game takes it. Changes nothing. */
	async function inspect(file) {
		const c = io.cfg;
		if (file.size < 22) refuse(CUT);
		const head = String.fromCharCode(...await slice(file, 0, 8));
		const s = head === "EAGPKG$$" ? await epkSource(file) : head.startsWith("PK") ? await zipSource(file) : refuse("This file is neither an EPK world nor a zip file with a Minecraft world.");
		const levels = {}, names = {};
		let sum = 0, n = 0;
		for await (const f of s.files()) {
			if (io.stop) throw new Cancelled();
			++n;
			if ((sum += f.size) > LIMIT.total) refuse("The file is too large to import: it would unpack to more than the browser can hold.");
			const m = OLD_PLAYER.exec(f.path);
			if (m && m[1] !== "player") names[m[2].toLowerCase()] = m[2];
			if (f.path !== "level.dat" && f.path !== "level.dat_old") continue;
			if (f.size > LIMIT.nbt) refuse(CUT);
			const b = await f.get();
			try { levels[f.path] = await readLevel(b); } catch (e) { console.warn("[worlds] " + f.path + " cannot be read: " + e.message); }
		}
		const l = levels["level.dat"] || levels["level.dat_old"];
		if (!l) refuse("The world's level.dat is missing or cannot be read.");
		const from = l.version ? "Minecraft " + l.version : l.dataVersion ? "another version of Minecraft" : "an old version of Minecraft";
		if (l.dataVersion > c.dataVersion) refuse("This world is from " + from + ", which is newer than " + c.version + ". A world cannot go back to an older version. The file has not been changed.");
		if (l.dataVersion < c.oldest) refuse("This world is from " + from + ". Minecraft " + c.version + " takes worlds from " + c.oldestName + " on here. "
			+ (c.oldest === 1343 && l.dataVersion < 1343 ? "Open it in 1.12.2, save it there and export it again." : "The file has not been changed."));
		s.level = l;
		s.levels = levels;
		s.names = names;
		s.size = sum;
		s.count = n;
		s.notes = levels["level.dat"] ? [] : ["The world's level.dat could not be read, the older copy beside it was taken. The last minutes may be missing."];
		return s;
	}

	async function importWorld(s, name) {
		const c = io.cfg, notes = s.notes.slice(), count = { bad: 0, open: 0, lived: 0, chunks: 0 };
		if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) {
			const e = await navigator.storage.estimate().catch(() => null);
			if (e && e.quota - e.usage < s.size) refuse("There is not enough free space in the browser's storage: the world needs " + Math.ceil(s.size / MB) + " MB, " + Math.max(0, Math.floor((e.quota - e.usage) / MB)) + " MB are free. Nothing was imported.");
		}
		io.total = s.size;
		const db = await openDb(c.db);
		try {
			const base = name.replace(/[\u0000-\u001f\uffff\\\/:*?"<>|.]/g, "_").trim().slice(0, 60).trim() || "World";
			for (let i = 0; i < 1000; ++i) {
				const folder = base + (i ? " (" + i + ")" : ""), path = "saves/" + folder;
				const ok = await lock(c.lock + folder, async () => {
					if ((await ask(db.transaction(STORE).objectStore(STORE).count(range(path)))) > 0) return false;
					pending(l => l.concat(folder));
					try {
						await store(s, new Writer(db, path), name, count);
					} catch (e) {
						// half a world must not stay; if even that fails, sweep() does it later (without level.dat it is not in the list)
						await remove(db, path).then(() => pending(l => l.filter(f => f !== folder)), x => console.error("[worlds] could not remove the rest: " + x));
						throw e;
					}
					pending(l => l.filter(f => f !== folder));
					return true;
				});
				if (!ok) continue;
				io.folder = folder;
				if (count.bad) notes.push(count.bad === 1 ? "A damaged chunk could not be read. The game will generate it anew." : count.bad + " damaged chunks could not be read. The game will generate them anew.");
				if (count.open) notes.push(count.open + " chunks at the edge of this world were never finished by the old version" + (count.lived ? ", players were near " + count.lived + " of them" : "")
					+ ". Minecraft generates such chunks anew when it converts the world. The original stays as it is in your file: keep it.");
				if (s.size > 1000 * MB) notes.push("This world is very large. It may not fit into the browser's memory when you open it.");
				io.notes = notes.join("\n");
				return;
			}
			refuse("No free folder was found for this world.");
		} finally {
			db.close();
		}
	}

	async function store(s, w, name, count) {
		const c = io.cfg;
		/** One chunk, whatever it was packed with, as zlib. */
		const chunk = async (path, type, b, old) => {
			let plain, z = b;
			try {
				if (type === 2) plain = await inflate(b, "deflate", LIMIT.nbt);
				else if (type === 1) z = zlibOf(gzipBody(b), plain = await inflate(b, "gzip", LIMIT.nbt));
				else z = await deflate(plain = type === 3 ? b : type === 4 ? lz4(b, LIMIT.nbt) : null);
				const f = nbt(plain, 2), get = k => f[k] ? f[k].value : 0;
				if (get("DataVersion") > c.dataVersion) refuse("Parts of this world are from a newer version of Minecraft. It was not imported, the file has not been changed.");
				if (old && get("DataVersion") < 1444 && f.Level && !(get("Level/TerrainPopulated") && get("Level/LightPopulated"))) {
					++count.open;
					if (get("Level/InhabitedTime") > 0) ++count.lived;
				}
			} catch (e) {
				if (e instanceof Refused || e instanceof Cancelled) throw e;
				++count.bad;
				return console.warn("[worlds] damaged chunk " + path + ": " + e.message);
			}
			++count.chunks;
			await w.put(path, z);
		};
		for await (const f of s.files()) {
			let m;
			if (SKIP.test(f.path) || EXTERNAL.test(f.path) || f.path === "level.dat" || f.path === "level.dat_old") {
				step(f.size);
			} else if ((m = REGION.exec(f.path))) {
				const b = await f.get(), v = view(b), rx = +m[2], rz = +m[3], old = /(^|\/)region\/$/.test(m[1]);
				if (b.length >= 8192) {
					for (let i = 0; i < 1024; ++i) {
						if (io.stop) throw new Cancelled();
						const at = v.getUint32(i * 4), from = (at >>> 8) * 4096;
						if (!at) continue;
						const x = rx * 32 + (i & 31), z = rz * 32 + (i >> 5), path = m[1] + "c." + x + "." + z + ".dat";
						const len = from >= 8192 && from + 5 <= b.length ? v.getInt32(from) : 0;
						if (len < 1 || from + 4 + len > b.length) {
							++count.bad;
							console.warn("[worlds] damaged chunk " + path);
							continue;
						}
						let data = b.subarray(from + 5, from + 4 + len);
						if (b[from + 4] & 128) { // too large for the region file: in a file of its own
							const e = s.find && s.find(m[1] + "c." + x + "." + z + ".mcc");
							if (!e) { ++count.bad; continue; }
							data = await e.get();
						}
						await chunk(path, b[from + 4] & 127, data, old);
					}
				} else if (b.length) ++count.bad;
				step(f.size);
			} else if ((m = CHUNK.exec(f.path))) {
				await chunk(m[1] + "c." + +m[2] + "." + +m[3] + ".dat", 2, await f.get(), /(^|\/)region\/$/.test(m[1]));
				step(f.size);
			} else if ((m = OLD_CHUNK.exec(f.path)) && s.kind === "epk") {
				const n = k => parseInt([...m[2].substr(k, 6)].reverse().join(""), 16) - 1900000, d = +m[1]; // the lowest digit comes first
				await chunk((d ? "DIM" + d + "/" : "") + "region/c." + n(0) + "." + n(6) + ".dat", 1, await f.get(), true);
				step(f.size);
			} else if (s.kind === "epk" && s.level.dataVersion < 1444 && (m = OLD_PLAYER.exec(f.path))) { // by name there, in small letters for the inventory
				await w.put((m[1] === "player" ? "playerdata" : m[1]) + "/" + playerId(s.names[m[2].toLowerCase()] || m[2]) + "." + m[3], await f.get());
				step(f.size);
			} else {
				await w.put(f.path, await f.get());
				step(f.size);
			}
		}
		const old = s.levels["level.dat_old"];
		if (old && s.levels["level.dat"]) await w.put("level.dat_old", await renameLevel(old, name));
		await w.flush();
		// last of all: only with it the world is in the list
		await w.put("level.dat", await renameLevel(s.level, name));
		await w.flush();
	}

	/** Imports that a closed tab has cut off: folders without a level.dat. */
	function pending(change) {
		if (typeof localStorage === "undefined") return [];
		const key = io.cfg.lock + ".importing";
		let l = [];
		try { l = JSON.parse(localStorage.getItem(key)) || []; } catch (e) { }
		if (change) {
			l = change(l);
			try { l.length ? localStorage.setItem(key, JSON.stringify(l)) : localStorage.removeItem(key); } catch (e) { }
		}
		return l;
	}
	async function sweep() {
		const l = pending();
		if (!l.length || io.phase === "import") return;
		const db = await openDb(io.cfg.db);
		try {
			for (const folder of l) await lock(io.cfg.lock + folder, async () => {
				if (!(await ask(db.transaction(STORE).objectStore(STORE).count("saves/" + folder + "/level.dat")))) await remove(db, "saves/" + folder);
				pending(q => q.filter(f => f !== folder));
			});
		} finally {
			db.close();
		}
	}

	// ---- export. The parts go into Blobs, which the browser may keep on the disk.

	function zipFile(out) {
		const dir = [], now = new Date(), date = Math.max(0, now.getFullYear() - 1980) << 9 | now.getMonth() + 1 << 5 | now.getDate(), time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1;
		let at = 0, size = 0;
		const add = b => { out.push(new Blob([b])); at += b.length; };
		return {
			put(path, b) {
				const n = utf8(path), h = new Uint8Array(30 + n.length), v = view(h), e = new Uint8Array(46 + n.length), w = view(e), crc = crc32(b);
				if (at + b.length > 0xFFF00000 || dir.length >= 65534) refuse("This world is too large for a zip file. Export it as EPK.");
				v.setUint32(0, 0x04034b50, true);
				w.setUint32(0, 0x02014b50, true);
				w.setUint16(4, 20, true);
				for (const [d, o] of [[v, 4], [w, 6]]) {
					d.setUint16(o, 20, true);
					d.setUint16(o + 2, 0x800, true); // names are UTF-8
					d.setUint16(o + 6, time, true);
					d.setUint16(o + 8, date, true);
					d.setUint32(o + 10, crc, true);
					d.setUint32(o + 14, b.length, true);
					d.setUint32(o + 18, b.length, true);
					d.setUint16(o + 22, n.length, true);
				}
				w.setUint32(42, at, true);
				h.set(n, 30);
				e.set(n, 46);
				dir.push(e);
				size += e.length;
				add(h);
				add(b);
			},
			end() {
				const from = at, e = new Uint8Array(22), v = view(e);
				if (dir.length) add(concat(dir, size));
				v.setUint32(0, 0x06054b50, true);
				v.setUint16(8, dir.length, true);
				v.setUint16(10, dir.length, true);
				v.setUint32(12, size, true);
				v.setUint32(16, from, true);
				add(e);
			}
		};
	}
	function epkFile(out, name, owner, type, count) {
		const int = n => { const b = new Uint8Array(4); view(b).setUint32(0, n); return b; }, add = (...l) => out.push(new Blob(l));
		const short = s => { let b = utf8(s); while (b.length > 250) b = utf8(s = s.slice(0, -1)); return b; };
		const head = (key, value) => add(utf8("HEAD"), Uint8Array.of(key.length), utf8(key), int(value.length), value, utf8(">"));
		const file = short(name + ".epk"), day = new Date(), note = utf8("\n\n #  Eagler EPK v2.0 (c) " + day.getFullYear() + " " + owner + "\n #  export: on " + day.toLocaleString("en-US") + "\n\n #  world name: " + name + "\n\n").subarray(0, 60000);
		const ms = new Uint8Array(8);
		view(ms).setBigUint64(0, BigInt(day.getTime()));
		add(utf8("EAGPKG$$\x06ver2.0"), Uint8Array.of(file.length), file, Uint8Array.of(note.length >> 8, note.length & 255), note, ms, int(count + 3), utf8("0"));
		head("file-type", utf8(type));
		head("world-name", utf8(name));
		head("world-owner", utf8(owner));
		return {
			put(path, b) {
				const n = utf8(path);
				if (n.length > 255) refuse("A file name in this world is too long for an EPK file. Export it as zip.");
				add(utf8("FILE"), Uint8Array.of(n.length), n, int(b.length + 5), int(crc32(b)), b, utf8(":>"));
			},
			end() { add(utf8("END$:::YEE:>")); }
		};
	}
	/** The caller holds the world's lock and has stored everything. Returns { blob, file, notes }. */
	async function exportWorld(folder, kind, owner) {
		const c = io.cfg, db = await openDb(c.db), path = "saves/" + folder, notes = [], out = [];
		try {
			const keys = (await keysOf(db, path)).map(k => k.slice(path.length + 1)).filter(k => k !== "session.lock");
			if (!keys.includes("level.dat")) refuse("This world has no level.dat.");
			const load = async list => { const r = await read(db, list.map(k => path + "/" + k)); step(list.length); return r; };
			let level = null;
			try { level = await readLevel((await load(["level.dat"]))[0]); } catch (e) { if (!(e instanceof Refused)) refuse("The world's level.dat cannot be read."); throw e; }
			io.done = 0;
			io.total = keys.length;
			const name = level.name || folder, file = name.replace(/[\u0000-\u001f\\\/:*?"<>|]/g, "_").trim() || "World";
			if (kind === "epk") {
				const e = epkFile(out, name, owner || "UNKNOWN", "epk/world" + c.version.replace(/\./g, ""), keys.length);
				for (let i = 0; i < keys.length; i += 64) {
					const part = keys.slice(i, i + 64);
					(await load(part)).forEach((b, k) => e.put(part[k], b));
				}
				e.end();
			} else {
				const z = zipFile(out), regions = new Map(), root = file.replace(/^\.+$/, "World") + "/";
				let lost = 0, bad = 0;
				for (const k of keys) {
					const m = CHUNK.exec(k);
					if (!m) { z.put(root + k, (await load([k]))[0]); continue; }
					const r = m[1] + "r." + (+m[2] >> 5) + "." + (+m[3] >> 5) + ".mca";
					if (!regions.has(r)) regions.set(r, []);
					regions.get(r).push([k, (+m[2] & 31) + (+m[3] & 31) * 32, m[2] + "." + m[3], m[1]]);
				}
				const now = Math.floor(Date.now() / 1000);
				for (const [r, list] of regions) {
					const parts = [], head = new Uint8Array(8192), h = view(head);
					let sector = 2;
					for (let i = 0; i < list.length; i += 64) {
						const part = list.slice(i, i + 64), data = await load(part.map(q => q[0]));
						for (let k = 0; k < part.length; ++k) {
							let b = data[k], type = 2;
							let plain = null;
							try { nbt(plain = await inflate(b, "deflate", LIMIT.nbt), 2); } catch (e) { // goes into the file as it is, and the player is told
								plain = null;
								++bad;
								console.warn("[worlds] damaged chunk " + part[k][0] + ": " + e.message);
							}
							if (plain && b.length + 5 > 255 * 4096) b = await deflate(plain); // packed better
							if (b.length + 5 > 255 * 4096) {
								if (level.dataVersion < 2203) { ++lost; continue; } // files beside the region files exist from 1.15 on
								z.put(root + part[k][3] + "c." + part[k][2] + ".mcc", b);
								b = new Uint8Array(0);
								type = 130;
							}
							const n = Math.ceil((b.length + 5) / 4096), s = new Uint8Array(n * 4096);
							view(s).setUint32(0, b.length + 1);
							s[4] = type;
							s.set(b, 5);
							h.setUint32(part[k][1] * 4, sector << 8 | n);
							h.setUint32(4096 + part[k][1] * 4, now);
							sector += n;
							parts.push(s);
						}
					}
					z.put(root + r, concat([head, ...parts], sector * 4096));
				}
				z.end();
				if (bad) notes.push(bad === 1 ? "The zip file holds a damaged chunk. Minecraft will generate it anew." : "The zip file holds " + bad + " damaged chunks. Minecraft will generate them anew.");
				if (lost) notes.push(lost + " chunks are too large for a normal Minecraft world and are missing in the zip file. An EPK file holds them.");
			}
			const blob = new Blob(out, { type: "application/octet-stream" });
			return { blob, file: file + (kind === "epk" ? ".epk" : ".zip"), notes };
		} finally {
			db.close();
		}
	}
	/** The id of the player in level.dat, null: there is none, undefined: he is there, but without an id that can be read. */
	function ownerId(level) {
		const f = level.fields, b = level.plain, id = f["Data/Player/UUID"], most = f["Data/Player/UUIDMost"], least = f["Data/Player/UUIDLeast"];
		if (!f["Data/Player"]) return null;
		const o = id && id.type === 11 ? b.subarray(id.at + 4, id.end) : most && least && most.type === 4 && least.type === 4 ? concat([b.subarray(most.at, most.end), b.subarray(least.at, least.end)], 16) : [];
		return o.length !== 16 ? undefined : [...o].map((q, i) => (i === 4 || i === 6 || i === 8 || i === 10 ? "-" : "") + q.toString(16).padStart(2, "0")).join("");
	}
	/** Removes the files of all players but the owner: only playerdata/<id>.dat and .dat_old, in one step, so all or none. The caller holds the world's lock. */
	async function clearPlayers(folder, owner) {
		const db = await openDb(io.cfg.db), path = "saves/" + folder;
		try {
			const keys = (await keysOf(db, path)).map(k => k.slice(path.length + 1)), players = keys.filter(k => PLAYER.test(k)), keep = new Set([playerId(owner)]);
			let level = null;
			try { level = await readLevel((await read(db, [path + "/level.dat"]))[0]); } catch (e) { refuse("The world's level.dat cannot be read. Nothing was deleted."); }
			const id = ownerId(level);
			if (id) keep.add(id);
			else if (id === undefined || players.length && !players.some(k => keep.has(PLAYER.exec(k)[1]))) refuse("It is not certain which of the players in this world is you. Nothing was deleted.");
			const gone = players.filter(k => !keep.has(PLAYER.exec(k)[1]));
			if (gone.length) await change(db, s => gone.forEach(k => s.delete(path + "/" + k)));
			return new Set(gone.map(k => PLAYER.exec(k)[1])).size;
		} finally {
			db.close();
		}
	}
	function download(blob, name) {
		const a = document.createElement("a");
		a.href = URL.createObjectURL(blob);
		a.download = name;
		a.style.display = "none";
		document.body.appendChild(a);
		a.click();
		a.remove();
		setTimeout(() => URL.revokeObjectURL(a.href), 600000);
	}

	// ---- for the screens: start something, then look at phase ("pick", "inspect", "ready", "import", "export", "done", "error", "idle")

	io.setup = function (db, lockName, version, dataVersion, oldest, oldestName) {
		io.cfg = { db, lock: lockName, version, dataVersion, oldest, oldestName };
		sweep().catch(e => console.warn("[worlds] sweep: " + e));
	};
	io.look = file => run("inspect", async () => {
		io.source = await inspect(file);
		io.name = io.source.level.name || file.name.replace(/\.[^.]*$/, "");
		io.text = io.source.level.version || "";
		return "ready";
	});
	io.pick = function (ext) {
		const i = document.createElement("input");
		++io.job;
		Object.assign(io, { phase: "pick", text: "", source: null });
		i.type = "file";
		i.accept = ext;
		i.style.display = "none";
		i.onchange = () => { i.remove(); i.files.length ? io.look(i.files[0]) : io.phase = "idle"; };
		i.oncancel = () => { i.remove(); if (io.phase === "pick") io.phase = "idle"; };
		document.body.appendChild(i);
		i.click();
	};
	io.take = name => run("import", async () => { const s = io.source; io.source = null; await importWorld(s, name); return "done"; });
	/** Some ports hold the lock while the edit screen is shown. */
	const locked = async (folder, action, end) => {
		await self.__eaglerWorldLockFree; // a lock just released is free a little later
		const r = self.__eaglerWorldLock ? await action() : await lock(io.cfg.lock + folder, action);
		if (r === false) refuse("This world is open in another tab. Save and quit there first. " + end);
		return r;
	};
	/** A copy of the world: written like an EPK file and read again with all its checks; then "ready", and take() as after a chosen file. */
	io.copy = (folder, owner) => run("export", async () => {
		const r = await locked(folder, () => exportWorld(folder, "epk", owner), "Nothing was copied.");
		if (io.stop) throw new Cancelled();
		io.source = await inspect(r.blob);
		io.name = io.source.level.name || folder;
		io.text = "";
		return "ready";
	});
	io.clear = (folder, owner) => run("clear", async () => {
		const n = await locked(folder, () => clearPlayers(folder, owner), "Nothing was deleted.");
		io.text = n === 0 ? "There was no data of other players." : "The data of " + n + (n === 1 ? " player was" : " players was") + " deleted.";
		return "done";
	});
	io.give = (folder, kind, owner) => run("export", async () => {
		const r = await locked(folder, () => exportWorld(folder, kind, owner), "Nothing was exported.");
		if (io.stop) throw new Cancelled();
		io.notes = r.notes.join("\n");
		io.text = r.file;
		io.total = r.blob.size;
		(io.sink || download)(r.blob, r.file);
		return "done";
	});
	io.cancel = function () { io.stop = true; if (io.phase !== "import" && io.phase !== "export" && io.phase !== "clear") { ++io.job; io.phase = "idle"; io.source = null; } };
	io.playerId = playerId;
	self.__eaglerWorldIO = io;
})();
if (typeof document !== "undefined") {
// Shared worlds ("LAN") for the ports from 1.13 on: relay servers, WebRTC and the way of guests' packets between the browsers and the server's
// worker. Relay protocol (version 1) and signalling are those of EaglercraftX 1.8 u53, so the same relays work. Page only; Java asks every
// frame (LanLink.java) and nothing here waits. One file for all versions.
//
// Between two browsers, on the data channel "lan": first one frame from the guest and one from the host with the Minecraft version, as in our
// ports up to 1.12.2 (LanVersion.java). Then messages in pieces: [1, bytes] more follows, [0, bytes] the last piece, [2, bytes] the last piece
// of a message that is deflated as a whole. A message is what the worker link carries: packets, each with its length in four bytes in front.
(function () {
	"use strict";
	const STORE = "eagler_relays_v1", PIECE = 0xFF00 - 1, HEAD = [0x7E, 0x45, 0x41, 0x47, 0x56]; // ~EAGV
	const MAX_GUESTS = 16, MAX_WAITING = 64 << 20; // bytes that wait for a slow guest
	const HOST_IN = { packet: 2 << 20, message: 4 << 20, second: 1 << 20, burst: 8 << 20 }, GUEST_IN = { packet: 8 << 20, message: 64 << 20, second: Infinity, burst: Infinity };
	const clean = s => String(s).replace(/[\x00-\x1f\x7f]/g, ""), now = () => performance.now(), version = () => window.__eaglerLanVersion || "";
	const FAIL = "Could not reach the relay";

	// ---- settings: one list for all versions of this site
	let set = null;
	function relayAddress(a) {
		a = clean(a).trim();
		if (!a) return null;
		if (!/^wss?:\/\//i.test(a)) if (a.includes("://")) return null; else a = (location.protocol === "https:" ? "wss://" : "ws://") + a;
		try { a = new URL(a); return a.hostname && !a.username && !a.password ? a.href : null; } catch (e) { return null; }
	}
	function presets() {
		const o = window.eaglercraftXOpts, l = o && Array.isArray(o.relays) ? o.relays : [];
		return l.map(r => ({ addr: r && relayAddress(r.addr || ""), comment: clean(r && r.comment || "").slice(0, 100), primary: !!(r && r.primary) })).filter(r => r.addr);
	}
	function onePrimary() { // the primary relay is always the first
		const l = set.relays, i = Math.max(0, l.findIndex(r => r.primary));
		if (l.length) l.unshift(l.splice(i, 1)[0]);
		l.forEach((r, n) => { r.primary = n === 0; });
	}
	function load() {
		if (set) return set;
		set = { relays: null, timeout: 4, hide: false };
		try {
			const s = JSON.parse(localStorage.getItem(STORE));
			if (s && Array.isArray(s.relays)) set.relays = s.relays.slice(0, 64).map(r => ({ addr: r && typeof r.addr === "string" && relayAddress(r.addr), comment: clean(r && r.comment || "").slice(0, 100), primary: !!(r && r.primary) })).filter(r => r.addr);
			if (s && s.timeout >= 1 && s.timeout <= 15) set.timeout = Math.floor(s.timeout);
			set.hide = !!(s && s.hide);
		} catch (e) { }
		if (!set.relays) set.relays = presets();
		onePrimary();
		return set;
	}
	function save() {
		try { localStorage.setItem(STORE, JSON.stringify({ relays: set.relays.map(r => ({ addr: r.addr, comment: r.comment, primary: r.primary })), timeout: set.timeout, hide: set.hide })); } catch (e) { console.warn("[lan] settings not saved: " + e); }
	}

	// ---- relay protocol
	function Out() { this.b = []; }
	Out.prototype = {
		u8(v) { this.b.push(v & 255); return this; },
		s8(s) { s = s.slice(0, 255); this.u8(s.length); for (let i = 0; i < s.length; ++i) this.u8(s.charCodeAt(i) > 255 ? 63 : s.charCodeAt(i)); return this; },
		s16(s) { if (s.length > 65535) throw new Error("text too long for the relay"); this.u8(s.length >> 8).u8(s.length); for (let i = 0; i < s.length; ++i) this.u8(s.charCodeAt(i)); return this; },
		end() { return new Uint8Array(this.b); }
	};
	function In(b) { this.b = b; this.p = 0; }
	In.prototype = {
		u8() { if (this.p >= this.b.length) throw new Error("cut packet"); return this.b[this.p++]; },
		u16() { return this.u8() << 8 | this.u8(); },
		s(n) { if (this.p + n > this.b.length) throw new Error("cut packet"); let s = ""; for (const e = this.p + n; this.p < e;) s += String.fromCharCode(this.b[this.p++]); return s; },
		s8() { return this.s(this.u8()); },
		s16() { return this.s(this.u16()); }
	};
	const ERRORS = ["internal error", "other protocol version", "invalid packet", "illegal operation", "bad length of the code", "incorrect code", "the world was closed", "unknown client"];
	function parse(data) {
		const r = new In(new Uint8Array(data)), t = r.u8(), m = { type: t };
		switch (t) {
			case 0x00: m.kind = r.u8(); m.version = r.u8(); m.code = clean(r.s8()); break;
			case 0x01: m.servers = []; for (let n = r.u16(); n > 0; --n) {
				const k = r.u8(), s = { urls: r.s16() }, u = r.s8(), p = r.s8();
				if (k === 0x54) { s.username = u; s.credential = p; } else if (k !== 0x53) throw new Error("unknown ICE server");
				if (/^(stun|turn)s?:/i.test(s.urls) && m.servers.length < 16) m.servers.push(s);
			} break;
			case 0x02: case 0x05: case 0x06: m.id = r.s8(); break;
			case 0x03: case 0x04: m.id = r.s8(); m.text = r.s16(); break;
			case 0x07: m.worlds = []; for (let n = r.u8(); n > 0; --n) m.worlds.push([clean(r.s8()), clean(r.s8())]); break;
			case 0x69: m.version = r.u8(); m.comment = clean(r.s8()); m.brand = clean(r.s8()); break;
			case 0x70: break; // certificate of u53's update service: not used
			case 0xFC: m.limited = true; break;
			case 0xFE: m.id = r.s8(); m.code = r.u8(); m.text = clean(r.s16()); break;
			case 0xFF: m.code = r.u8(); m.text = clean(r.s16()); break;
			default: throw new Error("unknown packet " + t);
		}
		return m;
	}
	/** Opens a relay and says hello. on(message) for all that comes, gone(why) once at the end, whoever ended it. */
	function relay(addr, kind, code, on, gone) {
		let ws, over = false, timer;
		const end = why => { if (over) return; over = true; clearTimeout(timer); try { ws && ws.close(); } catch (e) { } gone(why); };
		const r = { addr, send(o) { if (!over) try { ws.send(o.end()); } catch (e) { end(String(e.message || e)); } }, close() { end("closed"); }, settled() { clearTimeout(timer); }, get open() { return !over; } };
		try { ws = new WebSocket(addr); } catch (e) { setTimeout(() => end(FAIL + ": " + (e.message || e)), 0); return r; }
		ws.binaryType = "arraybuffer";
		timer = setTimeout(() => end("no answer from the relay"), load().timeout * 1000);
		ws.onopen = () => { r.at = now(); r.send(new Out().u8(0).u8(kind).u8(1).s8(code)); };
		ws.onmessage = e => {
			if (over || typeof e.data === "string") return;
			let m;
			try { m = parse(e.data); } catch (x) { return end("bad answer from the relay: " + x.message); }
			if (m.type === 0x70) return;
			if (m.limited) return end("the relay is busy, try again later");
			try { on(m, r); } catch (x) { console.error("[lan] " + (x && x.stack || x)); end(String(x && x.message || x)); }
		};
		ws.onclose = ws.onerror = () => end(r.at ? "the relay closed the connection" : FAIL);
		return r;
	}
	const relayError = m => "relay: " + (m.text || ERRORS[m.code] || "error " + m.code);

	// ---- the relay screen: pings
	const pings = new Map(); // addr -> { ms: -1 asking, 0 no connection, comment, problem }
	function ping() {
		for (const r of load().relays) {
			const old = pings.get(r.addr);
			if (old && old.ms < 0) continue;
			const p = { ms: -1, comment: "", problem: "" };
			pings.set(r.addr, p);
			relay(r.addr, 3, "", (m, s) => {
				if (m.type === 0x69) { p.ms = Math.max(1, Math.round(now() - s.at)); p.comment = m.comment; }
				else if (m.type === 0xFF) { p.ms = 1; p.problem = m.code !== 1 ? relayError(m) : /outdated client|client outdated/i.test(m.text) ? "Outdated Client!" : /outdated (server|relay)|(server|relay) outdated/i.test(m.text) ? "Outdated Relay!" : "Incompatible Relay!"; }
				s.close();
			}, () => { if (p.ms < 0) p.ms = 0; });
		}
	}
	/** Relays to try: the primary first, those that did not answer lately last. */
	function order(only) {
		const l = load().relays.filter(r => !only || r.addr === only), dead = r => { const p = pings.get(r.addr); return p && p.ms === 0 ? 1 : 0; };
		return (l.length || !only ? l : [{ addr: only }]).slice().sort((a, b) => dead(a) - dead(b)).map(r => r.addr);
	}

	// ---- the version in a world's name and at the start of a connection (LanVersion.java)
	function split(name) { const m = /^(.*) \[(\d+(?:\.\d+)+)\]$/.exec(name); return m && m[2].length <= 16 ? [m[1], m[2]] : [name, ""]; }
	const withVersion = name => { const t = " [" + version() + "]"; return name.slice(0, 252 - t.length) + t; };
	const other = v => "This world runs on " + (v ? "Minecraft " + v : "another Minecraft version") + ", this is Minecraft " + version() + ".";
	function versionFrame() { return new Uint8Array(HEAD.concat(Array.from(version(), c => c.charCodeAt(0)))); }
	/** undefined: not a version frame; "": one that cannot be read. */
	function readVersion(b) {
		if (b.length < HEAD.length || HEAD.some((v, i) => b[i] !== v)) return undefined;
		const s = String.fromCharCode.apply(null, b.subarray(HEAD.length, HEAD.length + 17));
		return /^[0-9A-Za-z._-]{1,16}$/.test(s) ? s : "";
	}

	// ---- one connection between two browsers, after the version frames
	async function through(kind, bytes, max) {
		const s = new kind("deflate-raw"), w = s.writable.getWriter(), r = s.readable.getReader(), parts = [];
		w.write(bytes).catch(() => { }); w.close().catch(() => { });
		let n = 0;
		for (let x; !(x = await r.read()).done;) { n += x.value.length; if (n > max) { r.cancel().catch(() => { }); throw new Error("message too large"); } parts.push(x.value); }
		return join(parts, n);
	}
	function join(parts, n) { const a = new Uint8Array(n); let p = 0; for (const x of parts) { a.set(x, p); p += x.length; } return a; }
	/** Whole packets only, none empty, none too large: the other side reads them without looking. */
	function whole(b, max) {
		let p = 0;
		while (p < b.length) {
			if (p + 4 > b.length) return false;
			const n = (b[p] << 24 | b[p + 1] << 16 | b[p + 2] << 8 | b[p + 3]) >>> 0;
			if (n < 1 || n > max || p + 4 + n > b.length) return false;
			p += 4 + n;
		}
		return true;
	}
	/** message(Uint8Array) for each message in order, gone(why) once. */
	function wire(pc, dc, limit, message, gone) {
		let over = false, last = false, coding = Promise.resolve(), decoding = Promise.resolve(), out = [], waiting = 0, pieces = [], size = 0, budget = limit.burst, at = now();
		const end = why => {
			if (over) return;
			over = true; out = []; pieces = [];
			try { dc.close(); } catch (e) { }
			setTimeout(() => { try { pc.close(); } catch (e) { } }, 100);
			gone(why);
		};
		const pump = () => {
			if (over) return;
			try {
				while (out.length && dc.bufferedAmount < 1 << 20) { const x = out.shift(); waiting -= x.length; dc.send(x); }
			} catch (e) { return end("could not send: " + (e.message || e)); }
			if (last && !out.length) dc.bufferedAmount === 0 ? setTimeout(() => end("closed"), 200) : setTimeout(pump, 20);
		};
		dc.bufferedAmountLowThreshold = 1 << 18;
		dc.onbufferedamountlow = pump;
		dc.onclose = () => { decoding = decoding.then(() => end("")); }; // what arrived before is read first: the reason of a kick
		dc.onerror = () => { };
		let lost;
		pc.onconnectionstatechange = () => {
			clearTimeout(lost);
			if (pc.connectionState === "failed" || pc.connectionState === "closed") decoding = decoding.then(() => end("The connection was lost"));
			else if (pc.connectionState === "disconnected") lost = setTimeout(() => end("The connection was lost"), 10000); // it often comes back
		};
		return {
			receive(b) {
				if (over || !b.length) return;
				if (limit.second !== Infinity) {
					const t = now(); budget = Math.min(limit.burst, budget + (t - at) / 1000 * limit.second) - b.length; at = t;
					if (budget < 0) return end("too much data");
				}
				size += b.length - 1;
				if (b[0] > 2 || size > limit.message || pieces.length > 4096) return end("bad data");
				pieces.push(b.subarray(1));
				if (b[0] === 1) return;
				const all = pieces.length === 1 ? pieces[0].slice() : join(pieces, size), packed = b[0] === 2;
				pieces = []; size = 0;
				decoding = decoding.then(async () => {
					if (over) return;
					const m = packed ? await through(DecompressionStream, all, limit.message) : all;
					if ((budget -= m.length - all.length) < 0) return end("too much data"); // small packed messages that become large
					if (over) return;
					if (!whole(m, limit.packet)) return end("bad data");
					if (m.length) message(m);
				}).catch(e => end("bad data: " + (e.message || e)));
			},
			send(b) {
				if (over || last) return;
				waiting += b.length;
				if (waiting > MAX_WAITING) return end("The connection is too slow");
				coding = coding.then(async () => {
					let d = b, kind = 0;
					if (b.length > 512) { const z = await through(CompressionStream, b, Infinity); if (z.length < b.length) { d = z; kind = 2; } }
					waiting -= b.length;
					for (let p = 0; p < d.length || p === 0; p += PIECE) {
						const x = d.subarray(p, p + PIECE), y = new Uint8Array(x.length + 1), more = p + PIECE < d.length;
						y[0] = more ? 1 : kind; y.set(x, 1); out.push(y); waiting += y.length;
					}
					pump();
				}).catch(e => end(String(e.message || e)));
			},
			/** After everything sent has left. */
			finish() { coding = coding.then(() => { if (!last) { last = true; pump(); setTimeout(() => end("closed"), 3000); } }); },
			end
		};
	}
	/** All own addresses at once, as the relay protocol wants them: when the browser has them, at the latest after some seconds. */
	function candidates(pc) {
		const l = [];
		return new Promise(done => {
			const end = () => { clearTimeout(t); done(JSON.stringify(l)); }, t = setTimeout(end, 4000);
			pc.addEventListener("icecandidate", e => { if (e.candidate && e.candidate.candidate) l.push({ sdpMLineIndex: e.candidate.sdpMLineIndex, candidate: e.candidate.candidate }); else if (!e.candidate) end(); });
		});
	}
	async function addCandidates(pc, text) {
		const l = JSON.parse(text);
		if (!Array.isArray(l) || l.length > 256) throw new Error("bad candidates");
		for (const c of l) try { await pc.addIceCandidate(new RTCIceCandidate({ sdpMLineIndex: c.sdpMLineIndex, candidate: String(c.candidate) })); } catch (e) { console.warn("[lan] candidate refused: " + e); }
	}
	function description(text, type) { const d = JSON.parse(text); if (!d || d.type !== type || typeof d.sdp !== "string") throw new Error("bad description"); return { type: d.type, sdp: d.sdp }; }

	// ---- host
	let worker = null, host = null, nextPipe = 2;
	const guests = new Map(); // pipe number -> wire
	const notices = [];
	function guest(h, id, servers) {
		const pc = new RTCPeerConnection({ iceServers: servers }), mine = candidates(pc), g = { id, pc }, w = worker;
		let link = null, pipe = 0, step = 0;
		const drop = why => { clearTimeout(timer); h.asking.delete(id); if (link) return link.end(why); try { pc.close(); } catch (e) { } };
		const timer = setTimeout(() => { if (!pipe) { console.warn("[lan] guest " + id + " did not get through"); drop("timeout"); } }, 20000);
		g.drop = drop;
		pc.ondatachannel = e => {
			const dc = e.channel;
			if (link || g.dc) return dc.close();
			g.dc = dc; dc.binaryType = "arraybuffer";
			dc.onmessage = ev => {
				if (!(ev.data instanceof ArrayBuffer)) return drop("bad data");
				const b = new Uint8Array(ev.data);
				if (pipe) return link.receive(b);
				if (link) return; // refused
				const v = readVersion(b);
				link = wire(pc, dc, HOST_IN, m => { if (worker === w && w) w.postMessage({ pipe: pipe, data: m.buffer }, [m.buffer]); }, why => {
					h.asking.delete(id);
					if (pipe && guests.delete(pipe) && worker === w && w) w.postMessage("close\n" + pipe);
				});
				try { dc.send(versionFrame()); } catch (x) { return drop("lost"); }
				if (v !== version() || worker !== w || !w || guests.size >= MAX_GUESTS) { setTimeout(() => drop("refused"), 2000); return; }
				clearTimeout(timer); h.asking.delete(id);
				pipe = nextPipe++;
				guests.set(pipe, link);
				w.postMessage("open\n" + pipe);
			};
		};
		g.message = async m => {
			try {
				if (m.type === 0x04 && step === 0) {
					step = 1;
					await pc.setRemoteDescription(description(m.text, "offer"));
					await pc.setLocalDescription(await pc.createAnswer());
					h.relay.send(new Out().u8(4).s8(id).s16(JSON.stringify(pc.localDescription)));
					step = 2;
				} else if (m.type === 0x03 && (step === 1 || step === 2)) {
					step = 3;
					await addCandidates(pc, m.text);
					h.relay.send(new Out().u8(3).s8(id).s16(await mine));
				} else if (m.type === 0x06 && !pipe) drop("failed");
			} catch (e) { console.warn("[lan] guest " + id + ": " + e); drop("bad data"); }
		};
		return g;
	}
	function unshare(kick) {
		const h = host; host = null;
		if (h) { h.over = true; if (h.relay) h.relay.close(); h.asking.forEach(g => g.drop("closed")); }
		if (kick) Array.from(guests.values()).forEach(w => w.finish());
	}
	function share(name, hidden) {
		unshare(false);
		const h = host = { state: "connecting", text: "", over: false, relay: null, asking: new Map(), code: "" }, list = order();
		const next = () => {
			if (h.over) return;
			const addr = list.shift();
			if (!addr) { h.state = "failed"; h.over = true; return; }
			h.text = "Connecting: " + addr;
			let servers = null, hello = false;
			h.relay = relay(addr, 1, withVersion(clean(name)) + (hidden ? ";1" : ";0"), (m, r) => {
				if (m.type === 0x00 && !hello) { hello = true; h.code = m.code; }
				else if (m.type === 0x01 && hello && !servers) { servers = m.servers; r.settled(); h.state = "open"; h.text = ""; }
				else if (m.type === 0x02 && servers) {
					if (!/^[A-Za-z0-9_-]{1,64}$/.test(m.id) || h.asking.has(m.id) || h.asking.size >= MAX_GUESTS) console.warn("[lan] guest refused");
					else h.asking.set(m.id, guest(h, m.id, servers));
				} else if ((m.type === 0x03 || m.type === 0x04 || m.type === 0x06) && h.asking.has(m.id)) h.asking.get(m.id).message(m);
				else if (m.type === 0xFF) { console.warn("[lan] " + relayError(m)); if (!servers) r.close(); }
			}, why => {
				if (h.over) return;
				console.warn("[lan] " + addr + ": " + why);
				if (!servers) return next();
				h.over = true; h.state = "lost"; notices.push("lost");
				if (host === h) host = null;
			});
		};
		next();
	}

	// ---- guest
	let guestOf = null;
	function leave() { const g = guestOf; guestOf = null; if (g) g.stop("closed"); }
	function joinWorld(code, only) {
		leave();
		const g = guestOf = { state: "connecting", text: "", kind: "", inbox: [], link: null }, list = order(only);
		let current = null, pc = null, over = false, timer;
		const fail = (kind, text) => { if (over || g.state === "open") return; over = true; clearTimeout(timer); g.state = "failed"; g.kind = kind; g.text = clean(text); if (current) current.close(); if (pc) try { pc.close(); } catch (e) { } };
		g.stop = () => { if (g.link) { over = true; if (current) current.close(); g.link.finish(); } else fail("closed", ""); };
		const next = () => {
			if (over) return;
			const addr = list.shift();
			if (!addr) return fail("notfound", "");
			g.text = "Connecting: " + addr;
			let step = 0, mine, id = "";
			// The direct way can stand before the host's addresses have come over the relay; it takes the success only after them
			const w = { up: false, got: false, done: false, tell() { if (this.up && this.got) { r0.send(new Out().u8(5).s8(g.peer || "")); if (this.done) r0.close(); } }, end() { r0.close(); } }; let r0;
			current = relay(addr, 2, code, async (m, r) => {
				try {
					if (m.type === 0xFF) { console.warn("[lan] " + relayError(m)); return step < 2 ? r.close() : fail("error", relayError(m)); }
					if (m.type === 0xFE && m.code === 0) return; // "Successful connection": the relay has done its part
					if (m.type === 0xFE) return step < 2 ? r.close() : fail("error", m.text || "The world does not answer");
					if (m.type === 0x00 && step === 0) step = 1;
					else if (m.type === 0x01 && step === 1) {
						step = 2; r.settled();
						timer = setTimeout(() => fail("error", ""), 30000);
						pc = new RTCPeerConnection({ iceServers: m.servers });
						mine = candidates(pc);
						r0 = r; channel(pc, w);
						await pc.setLocalDescription(await pc.createOffer());
						r.send(new Out().u8(4).s8("").s16(JSON.stringify(pc.localDescription)));
						step = 3;
					} else if (m.type === 0x04 && step === 3) {
						step = 4; id = m.id;
						await pc.setRemoteDescription(description(m.text, "answer"));
						r.send(new Out().u8(3).s8("").s16(await mine));
						step = 5;
					} else if (m.type === 0x03 && (step === 4 || step === 5)) { g.peer = m.id || id; await addCandidates(pc, m.text); w.got = true; w.tell(); }
				} catch (e) { console.warn("[lan] " + (e && e.stack || e)); fail("error", String(e && e.message || e)); }
			}, why => {
				if (over || g.state === "open") return;
				console.warn("[lan] " + addr + ": " + why);
				step < 2 ? next() : pc && pc.connectionState === "connected" ? 0 : fail("error", why);
			});
		};
		const channel = (pc, w) => {
			const dc = pc.createDataChannel("lan");
			dc.binaryType = "arraybuffer";
			dc.onopen = () => { w.up = true; w.tell(); try { dc.send(versionFrame()); } catch (e) { fail("error", ""); } };
			dc.onclose = () => fail("error", "");
			dc.onmessage = ev => {
				if (over && !g.link || !(ev.data instanceof ArrayBuffer)) return;
				const b = new Uint8Array(ev.data);
				if (g.link) return g.link.receive(b);
				const v = readVersion(b);
				if (v !== version()) return fail("version", other(v));
				g.link = wire(pc, dc, GUEST_IN, m => g.inbox.push(m.buffer), why => { g.closed = why || "closed"; });
				g.state = "open"; clearTimeout(timer);
				w.done = true; if (w.got) w.end();
			};
		};
		next();
	}

	// ---- the world list
	const lists = new Map(); // relay -> [[name, code]]
	let asked = 0, rounds = 0, changed = true;
	const asking = new Set(), dead = new Set();
	function scan(force) {
		if (force) { dead.clear(); rounds = 0; asked = 0; changed = true; }
		if (!supported() || asked && (now() - asked < 20000 || rounds >= 10)) return;
		asked = now(); ++rounds;
		const l = load().relays.map(r => r.addr);
		for (const k of Array.from(lists.keys())) if (!l.includes(k)) { lists.delete(k); changed = true; }
		for (const a of l) {
			if (asking.has(a) || dead.has(a)) continue;
			asking.add(a);
			let ok = false;
			relay(a, 4, "", (m, s) => { if (m.type === 0x07) { ok = true; if (JSON.stringify(lists.get(a) || []) !== JSON.stringify(m.worlds)) { lists.set(a, m.worlds); changed = true; } } s.close(); }, () => {
				asking.delete(a);
				if (!ok) { dead.add(a); if (lists.delete(a)) changed = true; }
			});
		}
	}
	const supported = () => typeof RTCPeerConnection !== "undefined" && typeof CompressionStream !== "undefined";
	const table = rows => rows.map(r => r.map(clean).join("\n")).join("\f");

	window.__eaglerLan = {
		// loader.js: the worker of the integrated server; null: it is gone
		server(w) { if (worker && worker !== w) { unshare(true); guests.clear(); } worker = w; },
		/** What the worker sends for a guest; false: not mine. */
		packets(pipe, data) { if (pipe < 2) return false; const g = guests.get(pipe); if (g) g.send(new Uint8Array(data)); return true; },
		text(s) {
			if (!s.startsWith("close\n")) return false;
			const n = +s.slice(6), g = guests.get(n);
			if (n < 2) return false;
			if (g) { guests.delete(n); g.finish(); }
			return true;
		},
		supported,
		relays() { const l = load().relays; return table(l.map(r => { const p = pings.get(r.addr) || { ms: 0, comment: "", problem: "" }; return [r.addr, p.comment || r.comment, String(p.ms), p.problem]; })); },
		/** The whole list as a text, and back: address, comment, "1" for the primary one. For the profile's backup. */
		relayTable() { return table(load().relays.map(r => [r.addr, r.comment, r.primary ? "1" : ""])); },
		setRelays(t) {
			const l = [];
			for (const s of t.split("\f").slice(0, 64)) { const r = s.split("\n"), a = relayAddress(r[0]); if (a && !l.some(x => x.addr === a)) l.push({ addr: a, comment: clean(r[1] || "").slice(0, 100), primary: r[2] === "1" }); }
			if (!l.length) return false;
			load().relays = l; onePrimary(); save(); return true;
		},
		addRelay(addr, comment, primary) {
			const a = relayAddress(addr), l = load().relays;
			if (!a) return "This is not a relay address. It looks like wss://relay.example.com/";
			if (l.some(r => r.addr === a)) return "This relay is in the list already.";
			if (l.length >= 64) return "The list is full.";
			l.splice(l.length ? 1 : 0, 0, { addr: a, comment: clean(comment).slice(0, 100), primary: false });
			if (primary) { l.forEach(r => { r.primary = r.addr === a; }); }
			onePrimary(); save(); ping(); return "";
		},
		removeRelay(i) { load().relays.splice(i, 1); onePrimary(); save(); },
		primaryRelay(i) { load().relays.forEach((r, n) => { r.primary = n === i; }); onePrimary(); save(); },
		defaultRelays() { const l = load().relays; for (const r of presets()) if (!l.some(x => x.addr === r.addr)) l.push(Object.assign(r, { primary: false })); onePrimary(); save(); ping(); },
		ping,
		timeout(v) { if (v > 0) { load().timeout = Math.min(15, v); save(); } return load().timeout; },
		hideCode(v) { if (v >= 0) { load().hide = v > 0; save(); } return load().hide; },
		share, unshare,
		/** "", or state, text, relay, code */
		shared() { return host ? [host.state, host.text, host.relay ? host.relay.addr : "", host.code].map(clean).join("\n") : ""; },
		hosting() { return !!(host && host.state === "open") || guests.size > 0; },
		guests() { return guests.size; },
		notice() { return notices.shift() || ""; },
		join: joinWorld, leave,
		/** state, kind of failure, text */
		joining() { return guestOf ? [guestOf.state, guestOf.kind, guestOf.text].join("\n") : "failed\nclosed\n"; },
		send(data) { if (guestOf && guestOf.link) guestOf.link.send(new Uint8Array(data)); },
		receive() { return guestOf && guestOf.inbox.length ? guestOf.inbox.shift() : null; },
		/** Null while it is open; else why it ended, to be asked when nothing is left to receive. */
		ended() { return !guestOf ? "closed" : guestOf.closed && !guestOf.inbox.length ? guestOf.closed : null; },
		scan,
		/** Null if nothing has changed since the last call. */
		worlds() {
			if (!changed) return null;
			changed = false;
			const rows = [];
			lists.forEach((l, a) => { for (const [n, code] of l) { const [name, v] = split(n); rows.push([name, code, a, v, v && v !== version() ? other(v) : ""]); } });
			return table(rows);
		}
	};
})();
}
// Start script of the 1.13+ WASM-GC ports; package.py puts the TeaVM runtime, the audio store and its index in front of it as classes.js.
// The page only sets window.eaglercraftXOpts and calls main(). The same file is the script of the Web Worker that runs the integrated server.
(function () {
	"use strict";
	var VERSION = "1.17.1", BUILD = "c85678d1ca1b19d6";
	if (typeof document === "undefined") return worker();
	var base = document.currentScript ? document.currentScript.src : location.href, module = null;
	window.__log = window.__log || [];
	window.__eaglerBuildId = BUILD;
	window.__eaglerLanVersion = VERSION;
	window.__eaglerBoot = window.__eaglerBoot || function (pct, text) { console.log("[boot] " + pct + "% " + text); };
	function url(n) { return new URL(n + "?v=" + BUILD, base).href; }
	window.main = async function () {
		var o = window.eaglercraftXOpts = Object.assign({ localStorageNamespace: "_eaglercraftX_" + VERSION.replace(/\./g, "_"), worldsDB: "worlds", resourcePacksDB: "resourcePacks",
			localesURI: "lang/", disableBlobURLs: true }, window.eaglercraftXOpts);
		o.enableEPKVersionCheck = false;
		if (!Array.isArray(o.assetsURI)) o.assetsURI = ["assets.epk", "sounds.epk"].map(function (n) { return { url: url(n), path: "" }; });
		try {
			var tv = await TeaVM.wasmGC.load(url("classes.wasm"), { stackDeobfuscator: { enabled: false } });
			module = tv.module;
			tv.exports.main([]);
		} catch (e) {
			console.error("[loader] " + (e && e.stack || e));
			var d = document.createElement("pre");
			d.style.cssText = "position:absolute;inset:0;margin:0;padding:20px;color:#fff;background:#400;white-space:pre-wrap;z-index:9";
			d.textContent = "The game could not start. It needs a browser with WebAssembly GC (Chrome 119, Firefox 120, Safari 18.2 or later).\n\n" + (e && e.stack || e);
			(document.getElementById(o.container) || document.body).appendChild(d);
		}
	};
	// the integrated server runs in a worker only: a worker that does not start is an error, not a reason to run the server here
	window.__eaglerStartServer = function (packets, text) {
		var w;
		function error(e) { text("error\nThe Web Worker of the integrated server failed: " + e); }
		try {
			w = new Worker(url("classes.js"), { name: "IntegratedServer" });
		} catch (e) {
			setTimeout(function () { error(e); }, 0);
			return { postMessage: function () { }, terminate: function () { } };
		}
		// pipes from 2 on are guests of a shared world (lan.js)
		var lan = window.__eaglerLan, end = w.terminate.bind(w);
		w.onmessage = function (e) {
			if (typeof e.data === "string") { lan.text(e.data) || text(e.data); } else { lan.packets(e.data.pipe, e.data.data) || packets(e.data.pipe, e.data.data); }
		};
		w.terminate = function () { lan.server(null); end(); };
		lan.server(w);
		w.onmessageerror = function () { error("unreadable message"); };
		w.onerror = function (e) { error((e.message || "could not load its script") + (e.error && e.error.stack ? "\n" + e.error.stack : "")); };
		var o = window.eaglercraftXOpts;
		w.postMessage({ module: module, data: url("data.epk"), opts: { container: o.container, localStorageNamespace: o.localStorageNamespace, worldsDB: o.worldsDB, resourcePacksDB: o.resourcePacksDB, enableEPKVersionCheck: false } });
		return w;
	};
	function worker() {
		var early = [], packets = null, text = null;
		self.__log = [];
		self.__eaglerBuildId = BUILD;
		function deliver(m) { typeof m === "string" ? text(m) : packets(m.pipe, m.data); }
		self.__eaglerConnect = function (p, t) {
			packets = p;
			text = t;
			early.forEach(deliver);
			early = null;
			return self;
		};
		self.onmessage = async function (e) {
			self.onmessage = function (e) { early ? early.push(e.data) : deliver(e.data); };
			self.eaglercraftXOpts = e.data.opts;
			self.__eaglerDataFile = e.data.data;
			var compile = WebAssembly.compile;
			WebAssembly.compile = function (m, o) { return m instanceof WebAssembly.Module ? Promise.resolve(m) : compile.call(WebAssembly, m, o); };
			try {
				var tv = await TeaVM.wasmGC.load(e.data.module, { stackDeobfuscator: { enabled: false } });
				tv.exports.main(["_worker_process_"]);
			} catch (x) {
				self.postMessage("error\n" + (x && x.stack || x));
			}
		};
	}
})();
