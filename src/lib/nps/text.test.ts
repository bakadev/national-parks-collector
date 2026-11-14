import { describe, expect, it } from "vitest";
import { cleanNpsText } from "./text";

describe("cleanNpsText", () => {
  it("leaves plain text alone", () => {
    expect(cleanNpsText("Open 24 hours a day.")).toBe("Open 24 hours a day.");
  });

  it("strips tags and keeps their text", () => {
    expect(cleanNpsText("Road <b>closed</b> for <a href=\"https://x.test\">repairs</a>.")).toBe("Road closed for repairs.");
    expect(cleanNpsText("<script>alert(1)</script>Hi")).toBe("alert(1)Hi");
  });

  it("turns br and closing p tags into newlines", () => {
    expect(cleanNpsText("One<br>Two<br/><p>Three</p><p>Four</p>Five")).toBe("One\nTwo\nThree\nFour\nFive");
  });

  it("decodes the common named and numeric entities", () => {
    expect(cleanNpsText("Rock &amp; Roll &lt;3 &gt; &quot;hi&quot; it&#39;s&nbsp;fine &#x2014; &#8212;")).toBe(
      'Rock & Roll <3 > "hi" it\'s fine — —',
    );
  });

  it("decodes once, so an escaped entity stays literal", () => {
    expect(cleanNpsText("&amp;lt;b&amp;gt;")).toBe("&lt;b&gt;");
  });

  it("keeps escaped tags as literal text rather than stripping them", () => {
    expect(cleanNpsText("a &lt;b&gt; c")).toBe("a <b> c");
  });

  it("leaves unknown or malformed entities as they are", () => {
    expect(cleanNpsText("&bogus; &#99999999999; &")).toBe("&bogus; &#99999999999; &");
  });

  it("collapses runs of spaces and blank lines, and trims", () => {
    expect(cleanNpsText("  a \t  b  \n\n\n\n c  ")).toBe("a b\n\nc");
  });
});
