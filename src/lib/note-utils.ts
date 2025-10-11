/**
 * Helper functions for handling note content conversions and validation
 */

/**
 * Validates if a string is a valid JSON
 */
export function isValidJson(str: string): boolean {
  try {
    JSON.parse(str);
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Checks if a string is HTML content
 */
export function isHtmlContent(str: string): boolean {
  return /<[a-z][\s\S]*>/i.test(str);
}

/**
 * Converts plain text to HTML format
 */
export function convertPlainTextToHtml(content: string): string {
  // Simple conversion of plain text to HTML
  return `<p>${content.replace(/\n/g, "</p><p>")}</p>`.replace(
    /<p><\/p>/g,
    "<p><br></p>"
  );
}

/**
 * Normalizes note content to ensure consistent TipTap HTML format
 */
export function normalizeNoteContent(content: string): string {
  // If already HTML content, keep it
  if (isHtmlContent(content)) {
    return content;
  }

  // If it's JSON, try to determine if it's TipTap format
  if (isValidJson(content)) {
    try {
      const parsed = JSON.parse(content);
      // Check if it looks like TipTap format
      if (parsed.type === "doc" && Array.isArray(parsed.content)) {
        // For TipTap JSON, we need to convert it to HTML for consistent storage
        // This would ideally use TipTap's generateHTML but we'll assume it's already
        // properly formatted HTML since we're in a server context
        if (typeof window !== "undefined") {
          // We're in the browser, assume we have access to the full TipTap API
          // Return as is since the editor components will handle the conversion
          return content;
        }
      }
    } catch (e) {
      // Fall through to plain text conversion
    }
  }

  // Otherwise convert plain text to HTML
  return convertPlainTextToHtml(content);
}

/**
 * Extracts plain text content from HTML for searching or display purposes
 */
export function extractPlainTextFromHtml(htmlContent: string): string {
  // Simple HTML to text conversion
  if (typeof window !== "undefined") {
    // Browser environment
    const tempDiv = document.createElement("div");
    tempDiv.innerHTML = htmlContent;
    return tempDiv.textContent || tempDiv.innerText || "";
  } else {
    // Server environment - basic regex replacement
    return htmlContent
      .replace(/<[^>]+>/g, " ") // Replace tags with space
      .replace(/\s+/g, " ") // Normalize whitespace
      .trim();
  }
}
