// Public booking stays closed until /book and /manage are set up and tested with VNNOX.
// While it is closed, every public call to action sends people to /contact instead.
// Flip this to true to send them back to /book.
export const PUBLIC_BOOKING_OPEN = false;

export const ctaLabel = PUBLIC_BOOKING_OPEN ? "Book plays" : "Contact Us";

export function ctaHref(bookingHref = "/book") {
  return PUBLIC_BOOKING_OPEN ? bookingHref : "/contact";
}
