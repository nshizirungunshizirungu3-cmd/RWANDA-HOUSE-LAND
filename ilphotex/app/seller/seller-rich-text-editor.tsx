"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";

const maxEditorHtmlLength = 1_500_000;
const maxEditorTextLength = 5000;
const maxInlineImages = 4;
const maxInlineImageBytes = 256 * 1024;

type Props = {
  id: string;
  label: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  maxTextLength?: number;
};

const fontFamilies = ["Arial", "Calibri", "Georgia", "Tahoma", "Times New Roman", "Verdana"];
const fontSizes = [
  { label: "10", value: "1" },
  { label: "12", value: "2" },
  { label: "14", value: "3" },
  { label: "18", value: "4" },
  { label: "24", value: "5" },
  { label: "32", value: "6" },
];

export default function SellerRichTextEditor({
  id,
  label,
  name,
  value,
  onChange,
  maxTextLength = maxEditorTextLength,
}: Props) {
  const editorRef = useRef<HTMLDivElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const selectionRef = useRef<Range | null>(null);
  const [editorError, setEditorError] = useState("");

  useEffect(() => {
    if (editorRef.current && editorRef.current.innerHTML !== value) {
      editorRef.current.innerHTML = value;
    }
  }, [value]);

  function saveSelection() {
    const selection = window.getSelection();
    if (selection?.rangeCount && editorRef.current?.contains(selection.anchorNode)) {
      selectionRef.current = selection.getRangeAt(0).cloneRange();
    }
  }

  function restoreSelection() {
    const editor = editorRef.current;
    if (!editor || !selectionRef.current) return;
    editor.focus();
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(selectionRef.current);
  }

  function updateValue() {
    const editor = editorRef.current;
    if (!editor) return;
    const html = editor.innerHTML;
    const textLength = (editor.innerText ?? "").trim().length;
    if (html.length > maxEditorHtmlLength) {
      setEditorError("This formatted content is too large. Remove some content or inserted images.");
      return;
    }
    if (textLength > maxTextLength) {
      setEditorError(`Keep the text under ${maxTextLength.toLocaleString()} characters.`);
      return;
    }
    setEditorError("");
    onChange(html);
  }

  function runCommand(command: string, commandValue?: string) {
    restoreSelection();
    document.execCommand(command, false, commandValue);
    updateValue();
    saveSelection();
  }

  function insertImage(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > maxInlineImageBytes) {
      setEditorError("Insert a JPEG, PNG or WebP image up to 256 KB.");
      return;
    }
    if ((editorRef.current?.querySelectorAll("img").length ?? 0) >= maxInlineImages) {
      setEditorError(`Insert no more than ${maxInlineImages} images in this editor.`);
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => setEditorError("The selected image could not be read.");
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        setEditorError("The selected image could not be read.");
        return;
      }
      restoreSelection();
      document.execCommand("insertImage", false, reader.result);
      updateValue();
      saveSelection();
    };
    reader.readAsDataURL(file);
  }

  const toolButton = (text: string, label: string, command: string, commandValue?: string) => (
    <button
      aria-label={label}
      className="min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50 focus-visible:outline-2 focus-visible:outline-[#1768ac]"
      onClick={() => runCommand(command, commandValue)}
      onMouseDown={(event) => {
        event.preventDefault();
        saveSelection();
      }}
      title={label}
      type="button"
    >
      {text}
    </button>
  );

  return (
    <section className="mt-1 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-sm">
      <div aria-label={`${label} formatting toolbar`} className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 bg-slate-50 p-2" role="toolbar">
        <select
          aria-label="Text style"
          className="h-8 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
          defaultValue="P"
          onChange={(event) => runCommand("formatBlock", event.target.value)}
          onMouseDown={saveSelection}
        >
          <option value="P">Paragraph</option><option value="H1">Heading 1</option><option value="H2">Heading 2</option><option value="H3">Heading 3</option><option value="BLOCKQUOTE">Quote / border</option>
        </select>
        <select
          aria-label="Font family"
          className="h-8 max-w-36 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
          defaultValue="Arial"
          onChange={(event) => runCommand("fontName", event.target.value)}
          onMouseDown={saveSelection}
        >
          {fontFamilies.map((font) => <option key={font} value={font}>{font}</option>)}
        </select>
        <select
          aria-label="Font size"
          className="h-8 w-16 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700"
          defaultValue="3"
          onChange={(event) => runCommand("fontSize", event.target.value)}
          onMouseDown={saveSelection}
        >
          {fontSizes.map((size) => <option key={size.value} value={size.value}>{size.label}</option>)}
        </select>
        {toolButton("B", "Bold", "bold")}
        {toolButton("I", "Italic", "italic")}
        {toolButton("U", "Underline", "underline")}
        {toolButton("S", "Strikethrough", "strikeThrough")}
        {toolButton("Left", "Align left", "justifyLeft")}
        {toolButton("Center", "Align center", "justifyCenter")}
        {toolButton("Right", "Align right", "justifyRight")}
        {toolButton("Justify", "Justify text", "justifyFull")}
        {toolButton("Bullets", "Bulleted list", "insertUnorderedList")}
        {toolButton("Numbered", "Numbered list", "insertOrderedList")}
        {toolButton("Indent", "Increase margin", "indent")}
        {toolButton("Outdent", "Decrease margin", "outdent")}
        {toolButton("Undo", "Undo", "undo")}
        {toolButton("Redo", "Redo", "redo")}
        <label className="flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700" title="Text color">
          Text
          <input
            aria-label="Text color"
            className="size-5 cursor-pointer border-0 bg-transparent p-0"
            onChange={(event) => runCommand("foreColor", event.target.value)}
            onMouseDown={saveSelection}
            type="color"
            defaultValue="#1e293b"
          />
        </label>
        <label className="flex h-8 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 text-xs text-slate-700" title="Highlight color">
          Highlight
          <input
            aria-label="Highlight color"
            className="size-5 cursor-pointer border-0 bg-transparent p-0"
            onChange={(event) => runCommand("hiliteColor", event.target.value)}
            onMouseDown={saveSelection}
            type="color"
            defaultValue="#fff2a8"
          />
        </label>
        <button
          className="min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-blue-50"
          onClick={() => {
            const href = window.prompt("Enter a web link (https://...)");
            if (href && /^https?:\/\//i.test(href)) runCommand("createLink", href);
            else if (href) setEditorError("Links must start with http:// or https://.");
          }}
          onMouseDown={(event) => {
            event.preventDefault();
            saveSelection();
          }}
          type="button"
        >
          Link
        </button>
        <button
          className="min-h-8 rounded-md border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-blue-50"
          onClick={() => imageInputRef.current?.click()}
          onMouseDown={(event) => {
            event.preventDefault();
            saveSelection();
          }}
          type="button"
        >
          Insert photo
        </button>
        <input
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          onChange={insertImage}
          ref={imageInputRef}
          type="file"
        />
        {toolButton("Clear", "Clear formatting", "removeFormat")}
      </div>
      <div
        aria-label={label}
        aria-multiline="true"
        aria-invalid={Boolean(editorError)}
        className="min-h-48 w-full px-4 py-3 text-sm leading-7 text-slate-800 outline-none focus:ring-2 focus:ring-inset focus:ring-blue-100 [&_blockquote]:my-3 [&_blockquote]:border-l-4 [&_blockquote]:border-[#1768ac] [&_blockquote]:pl-4 [&_h1]:my-3 [&_h1]:text-3xl [&_h1]:font-bold [&_h2]:my-3 [&_h2]:text-2xl [&_h2]:font-bold [&_h3]:my-2 [&_h3]:text-xl [&_h3]:font-semibold [&_img]:my-3 [&_img]:max-h-80 [&_img]:rounded-lg [&_img]:object-contain [&_li]:ml-5 [&_ol]:list-decimal [&_p]:my-2 [&_ul]:list-disc"
        contentEditable
        data-rich-text-editor={name}
        data-rich-text-invalid={Boolean(editorError)}
        id={id}
        onInput={updateValue}
        onKeyUp={saveSelection}
        onMouseUp={saveSelection}
        ref={editorRef}
        role="textbox"
        suppressContentEditableWarning
      />
      <input name={name} type="hidden" value={value} />
      {editorError ? <p aria-live="polite" className="border-t border-red-100 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">{editorError}</p> : null}
      <p className="border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500">
        Format text, headings, lists, color and alignment. Insert up to four JPEG, PNG or WebP photos (256 KB each).
      </p>
    </section>
  );
}
