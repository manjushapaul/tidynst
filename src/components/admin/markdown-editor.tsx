"use client";

import { Node, mergeAttributes } from "@tiptap/core";
import { Markdown } from "@tiptap/markdown";
import {
  useEditor,
  EditorContent,
  ReactNodeViewRenderer,
  NodeViewWrapper,
  type NodeViewProps,
} from "@tiptap/react";
import Image from "@tiptap/extension-image";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useState } from "react";
import { type EditableImage, MarkdownContent } from "@/components/content/markdown-content";
import {
  ARTICLE_IMAGE_DEFAULTS,
  type ArticleImageStyle,
  resolveImageStyle,
  splitImageSrc,
  withImageStyle,
} from "@/lib/content/article-image-style";
import { imageLayoutMarkdown, removeImageAt, setImageSrcAt } from "@/lib/content/body-images";
import { countWords, readingMinutes } from "@/lib/content/markdown";
import type { LinkTargets } from "@/lib/content/link-targets";
import { cn } from "@/lib/cn";
import { ImageStyleDialog } from "./article-image-style-editor";
import { LinkPicker } from "./link-picker";

function ImageLayoutNodeView({ node, updateAttributes, deleteNode }: NodeViewProps) {
  const encoded = typeof node.attrs.encoded === "string" ? node.attrs.encoded : "";
  const [editing, setEditing] = useState<{ index: number; src: string; alt: string } | null>(null);
  let block: { images?: Array<{ src?: unknown; alt?: unknown; caption?: unknown }>; layout?: string } | null =
    null;
  try {
    block = JSON.parse(decodeURIComponent(encoded));
  } catch {
    // Keep invalid or older data visible and intact for manual repair.
  }
  const images = block?.images ?? [];

  return (
    <NodeViewWrapper className="my-3 rounded-xl border border-dashed border-line bg-sand p-3 text-sm text-muted">
      <div className="mb-2 flex items-center justify-between gap-3">
        <span>Article image layout · {block?.layout ?? "custom"}</span>
        <span>
          {images.length} {images.length === 1 ? "image" : "images"}
        </span>
      </div>
      {images.length ? (
        <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {images.map((image, index) => (
            <li
              key={`${String(image.src)}-${index}`}
              className="relative rounded-lg border border-line bg-surface p-2"
            >
              {typeof image.src === "string" ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={image.src.split("#", 1)[0]}
                  alt={typeof image.alt === "string" ? image.alt : ""}
                  className="aspect-square w-full rounded-md object-contain"
                />
              ) : null}
              <button
                type="button"
                contentEditable={false}
                aria-label={`Edit image ${index + 1} appearance`}
                className="mt-1 mr-2 rounded-full px-2 py-1 text-xs font-medium text-oak-deep hover:bg-oak-pale"
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  if (typeof image.src === "string") {
                    setEditing({
                      index,
                      src: image.src,
                      alt: typeof image.alt === "string" ? image.alt : "",
                    });
                  }
                }}
              >
                Edit
              </button>
              <button
                type="button"
                contentEditable={false}
                aria-label={`Remove image ${index + 1} from article`}
                className="mt-1 rounded-full px-2 py-1 text-xs font-medium text-danger hover:bg-danger-pale"
                onMouseDown={(event) => event.preventDefault()}
                onClick={(event) => {
                  event.stopPropagation();
                  const remaining = images.filter((_, imageIndex) => imageIndex !== index);
                  if (!remaining.length) {
                    deleteNode();
                    return;
                  }
                  updateAttributes({
                    encoded: encodeURIComponent(JSON.stringify({ ...block, images: remaining })),
                  });
                }}
              >
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex items-center justify-between gap-3">
          <p>Image layout data could not be read.</p>
          <button
            type="button"
            contentEditable={false}
            className="text-xs font-medium text-danger"
            onClick={deleteNode}
          >
            Remove block
          </button>
        </div>
      )}
      <ImageStyleDialog
        image={editing}
        imageArrangement={
          block
            ? {
                direction:
                  block.layout === "gallery" || block.layout === "side-by-side" ? "horizontal" : "vertical",
                images: images.flatMap((image) =>
                  typeof image.src === "string"
                    ? [{ src: image.src, alt: typeof image.alt === "string" ? image.alt : "" }]
                    : [],
                ),
              }
            : undefined
        }
        initial={resolveImageStyle(editing ? splitImageSrc(editing.src).style : null, ARTICLE_IMAGE_DEFAULTS)}
        onClose={() => setEditing(null)}
        onSave={(style, direction) => {
          if (!editing || !block) return;
          const updatedImages = images.map((image, index) =>
            index === editing.index && typeof image.src === "string"
              ? { ...image, src: withImageStyle(image.src, style) }
              : image,
          );
          updateAttributes({
            encoded: encodeURIComponent(
              JSON.stringify({
                ...block,
                layout:
                  direction === "horizontal" ? "gallery" : direction === "vertical" ? "full" : block.layout,
                images: updatedImages,
              }),
            ),
          });
          setEditing(null);
        }}
      />
    </NodeViewWrapper>
  );
}

const ArticleImageLayout = Node.create({
  name: "tidynestImageLayout",
  group: "block",
  atom: true,
  selectable: true,
  addAttributes() {
    return { encoded: { default: "" } };
  },
  parseHTML() {
    return [
      {
        tag: "div[data-tidynest-image-layout]",
        getAttrs: (element) => ({ encoded: (element as HTMLElement).dataset.encoded ?? "" }),
      },
    ];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-tidynest-image-layout": "" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(ImageLayoutNodeView);
  },
  markdownTokenizer: {
    name: "tidynestImageLayout",
    level: "block",
    start: "```tidynest-images",
    tokenize(source) {
      const match = /^```tidynest-images\s*\n([^\n]+)\n```(?:\n|$)/.exec(source);
      if (!match) return undefined;
      return { type: "tidynestImageLayout", raw: match[0], encoded: match[1] ?? "" };
    },
  },
  parseMarkdown(token) {
    return { type: "tidynestImageLayout", attrs: { encoded: token.encoded ?? "" } };
  },
  renderMarkdown(node) {
    const encoded = typeof node.attrs?.encoded === "string" ? node.attrs.encoded : "";
    return `\`\`\`tidynest-images\n${encoded}\n\`\`\`\n\n`;
  },
});

function adjacentStandaloneImages(markdown: string, sourceStart: number) {
  const matches = [...markdown.matchAll(/^!\[([^\]\n]*)\]\(([^)\s]+)(?:\s+"([^"\n]*)")?\)[ \t]*$/gm)];
  const selectedIndex = matches.findIndex((match) => {
    const start = match.index ?? -1;
    return start <= sourceStart && start + match[0].length > sourceStart;
  });
  if (selectedIndex < 0) return null;

  let first = selectedIndex;
  let last = selectedIndex;
  while (first > 0) {
    const previous = matches[first - 1]!;
    const current = matches[first]!;
    const gap = markdown.slice((previous.index ?? 0) + previous[0].length, current.index ?? 0);
    if (gap.trim()) break;
    first -= 1;
  }
  while (last < matches.length - 1) {
    const current = matches[last]!;
    const next = matches[last + 1]!;
    const gap = markdown.slice((current.index ?? 0) + current[0].length, next.index ?? 0);
    if (gap.trim()) break;
    last += 1;
  }

  return {
    start: matches[first]!.index ?? 0,
    end: (matches[last]!.index ?? 0) + matches[last]![0].length,
    images: matches.slice(first, last + 1).map((match) => ({
      src: match[2]!,
      altText: match[1]!,
      caption: match[3] ?? "",
    })),
  };
}

export function MarkdownEditor({
  id,
  name = "body",
  value,
  onChange,
  describedBy,
  invalid,
  insertRef,
  layoutHint,
  imageStyles,
  linkTargets,
}: {
  id: string;
  name?: string;
  value: string;
  onChange: (value: string) => void;
  describedBy?: string;
  invalid?: boolean;
  insertRef?: { current: ((snippet: string, options?: { block?: boolean }) => void) | null };
  layoutHint?: string | null;
  imageStyles?: ArticleImageStyle;
  linkTargets?: LinkTargets;
}) {
  const [pane, setPane] = useState<"write" | "preview">("write");
  const [linking, setLinking] = useState<{ from: number; to: number; selectedText: string } | null>(null);
  const [editing, setEditing] = useState<EditableImage | null>(null);
  const articleStyle = imageStyles ?? ARTICLE_IMAGE_DEFAULTS;
  const words = countWords(value);
  const minutes = readingMinutes(value);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [StarterKit, Image.configure({ allowBase64: false }), ArticleImageLayout, Markdown],
    content: value,
    contentType: "markdown",
    onUpdate: ({ editor: updated }) => {
      const markdown = updated.getMarkdown();
      if (markdown !== value) onChange(markdown);
    },
    editorProps: {
      attributes: {
        id,
        "aria-label": "Article body visual editor",
        "aria-describedby": [describedBy, layoutHint === null ? undefined : `${id}-layout-hint`]
          .filter(Boolean)
          .join(" "),
        "aria-invalid": invalid ? "true" : "false",
        class: "tiptap-editor-content",
        spellcheck: "true",
      },
    },
  });

  useEffect(() => {
    if (!editor || editor.getMarkdown() === value) return;
    editor.commands.setContent(value, { contentType: "markdown", emitUpdate: false });
  }, [editor, value]);

  const insert = useCallback(
    (snippet: string) => {
      if (!editor) return;
      editor.chain().focus().insertContent(snippet, { contentType: "markdown" }).run();
    },
    [editor],
  );

  useEffect(() => {
    if (!insertRef) return;
    insertRef.current = insert;
    return () => {
      if (insertRef.current === insert) insertRef.current = null;
    };
  }, [insert, insertRef]);

  function openLinkPicker() {
    if (!editor) return;
    const { from, to } = editor.state.selection;
    setLinking({ from, to, selectedText: editor.state.doc.textBetween(from, to, " ") });
  }

  function insertChosenLink(url: string, text: string, fallback: string) {
    if (!editor || !linking) return;
    editor
      .chain()
      .focus()
      .setTextSelection({ from: linking.from, to: linking.to })
      .insertContent({
        type: "text",
        text: text || linking.selectedText || fallback,
        marks: [{ type: "link", attrs: { href: url } }],
      })
      .run();
    setLinking(null);
  }

  function applyTip() {
    if (!editor) return;
    const { from } = editor.state.selection;
    editor.chain().focus().toggleBlockquote().run();
    editor
      .chain()
      .focus()
      .insertContentAt(from, { type: "text", text: "Tip: ", marks: [{ type: "bold" }] })
      .run();
  }

  return (
    <div>
      <input type="hidden" name={name} value={value} />
      <div className="mb-2 flex items-center justify-between gap-3">
        <div className="flex rounded-full bg-sand p-1 lg:hidden" role="tablist" aria-label="Editor panes">
          {(["write", "preview"] as const).map((item) => (
            <button
              key={item}
              type="button"
              role="tab"
              aria-selected={pane === item}
              className={cn(
                "rounded-full px-3 py-1.5 text-sm font-medium",
                pane === item ? "bg-surface text-ink shadow-sm" : "text-muted",
              )}
              onClick={() => setPane(item)}
            >
              {item === "write" ? "Edit" : "Preview"}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">
          {words} {words === 1 ? "word" : "words"} · {minutes} min read
        </p>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className={cn(pane === "write" ? "block" : "hidden", "lg:block")}>
          <div className="relative">
            <div
              role="toolbar"
              aria-label="Formatting"
              aria-controls={id}
              className="mb-2 flex flex-wrap gap-1 rounded-xl border border-line bg-sand p-1"
            >
              <button
                type="button"
                title="Section heading"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 2 }).run()}
                className="editor-tool"
              >
                Heading
              </button>
              <button
                type="button"
                title="Subheading"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleHeading({ level: 3 }).run()}
                className="editor-tool"
              >
                Subheading
              </button>
              <button
                type="button"
                title="Bold (Ctrl or ⌘ + B)"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleBold().run()}
                className="editor-tool font-bold"
              >
                Bold
              </button>
              <button
                type="button"
                title="Italic (Ctrl or ⌘ + I)"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleItalic().run()}
                className="editor-tool italic"
              >
                Italic
              </button>
              <button
                type="button"
                title="Bulleted list"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleBulletList().run()}
                className="editor-tool"
              >
                • List
              </button>
              <button
                type="button"
                title="Numbered list"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => editor?.chain().focus().toggleOrderedList().run()}
                className="editor-tool"
              >
                1. List
              </button>
              <button
                type="button"
                title="Practical tip box"
                onMouseDown={(event) => event.preventDefault()}
                onClick={applyTip}
                className="editor-tool"
              >
                Tip
              </button>
              <button
                type="button"
                title="Link"
                aria-haspopup={linkTargets ? "dialog" : undefined}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() =>
                  linkTargets
                    ? openLinkPicker()
                    : editor?.chain().focus().toggleLink({ href: "https://" }).run()
                }
                className="editor-tool"
              >
                Link
              </button>
            </div>
            {linking && linkTargets ? (
              <LinkPicker
                targets={linkTargets}
                selectedText={linking.selectedText}
                onInsert={insertChosenLink}
                onClose={() => {
                  setLinking(null);
                  editor?.commands.focus();
                }}
              />
            ) : null}
          </div>
          <div
            className={cn(
              "min-h-80 rounded-xl border bg-surface px-4 py-3",
              invalid ? "border-red-500" : "border-line",
            )}
          >
            <EditorContent editor={editor} />
          </div>
          {layoutHint === null ? null : (
            <p id={`${id}-layout-hint`} className="mt-2 text-xs text-muted">
              {layoutHint ??
                "On the article page, a section (starting with a Heading) that contains an image shows that image beside its text, alternating left and right. Use Enter in a list to add an item; press Enter on an empty item to end the list."}
            </p>
          )}
        </div>
        <div className={cn(pane === "preview" ? "block" : "hidden", "lg:block")}>
          <div
            className="min-h-80 overflow-auto rounded-xl border border-line bg-canvas p-4"
            aria-label="Preview"
          >
            {value.trim() ? (
              <MarkdownContent
                markdown={value}
                className="article-editor-preview prose-tn max-w-none text-base"
                onRemoveImage={({ start, end }) => {
                  if (
                    window.confirm(
                      "Do you want to delete this image from the article?\n\nIt stays in the media library, so you can add it again later.",
                    )
                  ) {
                    onChange(removeImageAt(value, start, end));
                  }
                }}
                onEditImage={imageStyles ? setEditing : undefined}
              />
            ) : (
              <p className="text-sm text-muted">The preview appears here as you write.</p>
            )}
          </div>
        </div>
      </div>
      {imageStyles ? (
        <ImageStyleDialog
          image={editing}
          imageArrangement={
            editing ? { direction: "vertical", images: [{ src: editing.src, alt: editing.alt }] } : undefined
          }
          initial={resolveImageStyle(editing?.style ?? null, articleStyle)}
          onClose={() => setEditing(null)}
          onSave={(style, direction) => {
            if (!editing) return;
            const src = withImageStyle(editing.src, style, articleStyle);
            if (direction === "horizontal") {
              const adjacent = adjacentStandaloneImages(value, editing.start);
              if (adjacent) {
                const images = adjacent.images.map((image) =>
                  image.src === editing.src ? { ...image, src } : image,
                );
                onChange(
                  `${value.slice(0, adjacent.start)}${imageLayoutMarkdown(images, "horizontal")}${value.slice(adjacent.end)}`,
                );
              }
              return;
            }
            onChange(setImageSrcAt(value, editing.start, editing.end, src));
          }}
        />
      ) : null}
    </div>
  );
}
