import { cpp } from "@codemirror/lang-cpp";
import { css } from "@codemirror/lang-css";
import { go } from "@codemirror/lang-go";
import { html } from "@codemirror/lang-html";
import { java } from "@codemirror/lang-java";
import { javascript } from "@codemirror/lang-javascript";
import { json } from "@codemirror/lang-json";
import { php } from "@codemirror/lang-php";
import { python } from "@codemirror/lang-python";
import { rust } from "@codemirror/lang-rust";
import { sql } from "@codemirror/lang-sql";
import { xml } from "@codemirror/lang-xml";
import type { Extension } from "@codemirror/state";

export type SupportedEditorLanguage =
  | "javascript"
  | "typescript"
  | "jsx"
  | "tsx"
  | "python"
  | "java"
  | "c"
  | "cpp"
  | "sql"
  | "json"
  | "html"
  | "css"
  | "xml"
  | "go"
  | "rust"
  | "php";

export function getCodeMirrorLanguageExtension(language: string): Extension[] {
  switch (language.toLowerCase()) {
    case "javascript":
    case "js":
      return [javascript()];
    case "typescript":
    case "ts":
      return [javascript({ typescript: true })];
    case "jsx":
      return [javascript({ jsx: true })];
    case "tsx":
      return [javascript({ jsx: true, typescript: true })];
    case "python":
    case "py":
      return [python()];
    case "java":
      return [java()];
    case "c":
    case "cpp":
    case "c++":
      return [cpp()];
    case "sql":
      return [sql()];
    case "json":
      return [json()];
    case "html":
      return [html()];
    case "css":
      return [css()];
    case "xml":
      return [xml()];
    case "go":
    case "golang":
      return [go()];
    case "rust":
    case "rs":
      return [rust()];
    case "php":
      return [php()];
    default:
      return [];
  }
}
