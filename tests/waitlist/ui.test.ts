import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { WaitlistButton } from "@/components/events/WaitlistButton";
import { buildEmail, samplePayload } from "@/lib/email/registry";
import { render } from "react-email";
import { createElement } from "react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("WaitlistButton states", () => {
  it("not waiting: offers to join", () => {
    const html = renderToStaticMarkup(
      createElement(WaitlistButton, {
        eventId: "e",
        dayIds: [],
        initialPosition: null,
      }),
    );
    expect(html).toContain("Bekleme listesine katıl");
    expect(html).not.toContain("Listeden çık");
  });

  it("waiting: shows the place in line and a leave button", () => {
    const html = renderToStaticMarkup(
      createElement(WaitlistButton, {
        eventId: "e",
        dayIds: [],
        initialPosition: 3,
        hasFee: true,
      }),
    );
    expect(html).toContain("Sıradaki 3. kişisin");
    expect(html).toContain("Listeden çık");
    expect(html).toContain("24 saat");
  });

  it("compact (Etkinliklerim) keeps position and leave button, drops the long text", () => {
    const html = renderToStaticMarkup(
      createElement(WaitlistButton, {
        eventId: "e",
        dayIds: [],
        initialPosition: 1,
        compact: true,
      }),
    );
    expect(html).toContain("Sıradaki 1. kişisin");
    expect(html).not.toContain("otomatik yapılır");
  });
});

describe("waitlist e-mail (promoted)", () => {
  const ctx = {
    locale: "tr" as const,
    baseUrl: "https://example.test",
    fullName: "Ayşe Yılmaz",
    preferencesUrl: null,
    unsubscribeUrl: null,
  };

  it("paid event: subject says registered, body has payment code and the deadline", async () => {
    const built = buildEmail(
      "waitlist_seat_open",
      samplePayload("waitlist_seat_open"),
      ctx,
    );
    expect(built.subject).toContain("kaydın yapıldı");
    const html = await render(built.element);
    expect(html).toContain("KPD-9Q2M");
    expect(html).toContain("bir sonraki kişiye");
  });

  it("free event: no payment block, links to the QR code; English works too", async () => {
    const payload = {
      event: {
        title: "Kahve",
        slug: "kahve",
        starts_at: "2027-04-17T06:30:00+00:00",
      },
      registration_no: "K-1",
      promoted: true,
    };
    const html = await render(
      buildEmail("waitlist_seat_open", payload, ctx).element,
    );
    expect(html).not.toContain("IBAN");
    expect(html).toContain("https://example.test/qr");
    const en = buildEmail("waitlist_seat_open", payload, {
      ...ctx,
      locale: "en",
    });
    expect(en.subject).toContain("you're registered");
  });
});
