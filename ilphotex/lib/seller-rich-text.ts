import sanitizeHtml from "sanitize-html";

export const sellerRichTextLimits = {
  description: 5000,
  categoryDetails: 3000,
  html: 1_500_000,
  inlineImages: 4,
  inlineImageBytes: 256 * 1024,
};

const allowedColor = [/^#[\da-f]{3,8}$/i, /^rgba?\([\d\s.,%]+\)$/i, /^[a-z]{3,20}$/i];
const allowedLength = [/^\d{1,3}(px|pt|em|rem|%)$/i];

const richTextOptions: sanitizeHtml.IOptions = {
  allowedTags: [
    "a", "b", "blockquote", "br", "caption", "div", "em", "font", "h1", "h2",
    "h3", "h4", "h5", "h6", "hr", "i", "img", "li", "ol", "p", "s", "span",
    "strong", "table", "tbody", "td", "th", "thead", "tr", "u", "ul",
  ],
  allowedAttributes: {
    "*": ["style"],
    a: ["href", "target", "rel"],
    font: ["color", "face", "size"],
    img: ["src", "alt", "title", "width", "height"],
  },
  allowedStyles: {
    "*": {
      color: allowedColor,
      "background-color": allowedColor,
      "font-family": [/^(Arial|Calibri|Georgia|Tahoma|Times New Roman|Verdana)(,\s*(Arial|Calibri|Georgia|Tahoma|Times New Roman|Verdana))*$/i],
      "font-size": allowedLength,
      "text-align": [/^(left|center|right|justify)$/i],
      "margin-left": allowedLength,
      "margin-right": allowedLength,
      border: [/^(0|[1-9]\d*(px|pt)?)\s+(solid|dashed|dotted)\s+#[\da-f]{3,8}$/i],
      "border-left": [/^(0|[1-9]\d*(px|pt)?)\s+(solid|dashed|dotted)\s+#[\da-f]{3,8}$/i],
    },
  },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesByTag: { img: ["data"] },
  allowProtocolRelative: false,
  transformTags: {
    img: (tagName, attributes) => {
      const source = attributes.src ?? "";
      const isAllowedImage = /^data:image\/(?:jpeg|png|webp);base64,[\da-z+/]+=*$/i.test(source);
      return {
        tagName,
        attribs: {
          alt: attributes.alt ?? "",
          ...(isAllowedImage ? { src: source } : {}),
        },
      };
    },
  },
};

export function sanitizeSellerRichText(value: unknown) {
  if (typeof value !== "string" || value.length > sellerRichTextLimits.html) return null;
  const html = sanitizeHtml(value, richTextOptions);
  const imageCount = (html.match(/<img\b/gi) ?? []).length;
  if (imageCount > sellerRichTextLimits.inlineImages) return null;
  const plainText = sanitizeHtml(html, {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/&nbsp;/gi, " ")
    .trim();
  return { html, plainText };
}
