type TicketRow = {
  ticket: { id: number; grossAmount: number };
  booking: { id: number; status: string; paymentMethod: string | null; subtotal: number; merchantNet: number };
};

export function isSimulatedTicket(booking: TicketRow["booking"]) {
  return booking.status !== "paid" || /simula|testing/i.test(booking.paymentMethod || "");
}

// Allocate the booked merchant share across issued tickets, including older
// demo tickets whose stored payable amount is zero. Keep rupiah rounding exact
// when all tickets in the order are checked in.
export function simulationRevenueByTicket(rows: TicketRow[]) {
  const grossByBooking = new Map<number, number>();
  const amounts = new Map<number, number>();
  for (const { ticket, booking } of [...rows].sort((a, b) => a.ticket.id - b.ticket.id)) {
    if (!isSimulatedTicket(booking) || booking.subtotal <= 0) continue;
    const before = grossByBooking.get(booking.id) || 0;
    const after = Math.min(booking.subtotal, before + ticket.grossAmount);
    const share = (gross: number) => Math.round(gross * booking.merchantNet / booking.subtotal);
    amounts.set(ticket.id, share(after) - share(before));
    grossByBooking.set(booking.id, after);
  }
  return amounts;
}
