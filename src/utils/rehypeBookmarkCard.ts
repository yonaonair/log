import type { Root, Element, ElementContent, Properties } from "hast";
import { visit } from "unist-util-visit";

function text(value: string): { type: "text"; value: string } {
  return { type: "text", value };
}

function el(
  tagName: string,
  properties: Properties,
  children: ElementContent[] = []
): Element {
  return { type: "element", tagName, properties, children };
}

function getAttr(props: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const value = props[key];
    if (typeof value === "string" && value) return value;
  }
  return "";
}

/**
 * The editor's Bookmark node only serializes its data-* attributes to markdown
 * (see admin/extensions/Bookmark.tsx) — the visual card markup is generated
 * client-side in the editor and never lands in the saved file. Without this,
 * published posts render an empty <div data-type="bookmark"> with no visible
 * content at all.
 */
export function rehypeBookmarkCard() {
  return (tree: Root) => {
    visit(tree, "element", (node: Element, index, parent) => {
      if (node.tagName !== "div" || !parent || index === undefined) return;

      const props = (node.properties ?? {}) as Record<string, unknown>;
      const isBookmark =
        props.dataType === "bookmark" || props["data-type"] === "bookmark";
      if (!isBookmark) return;

      const url = getAttr(props, "url");
      if (!url) return;

      const title = getAttr(props, "title") || url;
      const description = getAttr(props, "description");
      const image = getAttr(props, "image");
      const siteName = getAttr(props, "sitename", "siteName");
      const favicon = getAttr(props, "favicon");

      const siteRow: ElementContent[] = [];
      if (favicon) {
        siteRow.push(
          el("img", { src: favicon, alt: "", className: ["bookmark-favicon"] })
        );
      }
      siteRow.push(el("span", {}, [text(siteName)]));

      const bodyChildren: ElementContent[] = [
        el("div", { className: ["bookmark-site"] }, siteRow),
        el("div", { className: ["bookmark-title"] }, [text(title)]),
      ];
      if (description) {
        bodyChildren.push(
          el("div", { className: ["bookmark-desc"] }, [text(description)])
        );
      }
      bodyChildren.push(
        el("div", { className: ["bookmark-url"] }, [text(url)])
      );

      const children: ElementContent[] = [
        el("div", { className: ["bookmark-body"] }, bodyChildren),
      ];
      if (image) {
        children.push(
          el("div", { className: ["bookmark-img"] }, [
            el("img", { src: image, alt: title }),
          ])
        );
      }

      parent.children[index] = el(
        "a",
        {
          href: url,
          target: "_blank",
          rel: ["noopener", "noreferrer"],
          className: ["bookmark-card"],
        },
        children
      );
    });
  };
}
