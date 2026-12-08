(() => {
  const key = "easyticket-order-history";
  const list = document.getElementById("orderHistory");
  const empty = document.getElementById("emptyOrders");
  const clear = document.getElementById("clearOrders");

  function render() {
    let orders;
    try { orders = JSON.parse(localStorage.getItem(key) || "[]"); } catch { orders = []; }
    const valid = Array.isArray(orders)
      ? [...new Set(orders.filter(code => typeof code === "string" && /^ET[A-Z0-9]{6,38}$/i.test(code)))].slice(0, 20)
      : [];
    list.replaceChildren(...valid.map(code => {
      const row = document.createElement("li");
      const link = document.createElement("a");
      link.href = "/checkout/" + encodeURIComponent(code) + "/";
      link.textContent = "Buka pesanan " + code;
      row.append(link);
      return row;
    }));
    empty.hidden = valid.length > 0;
    list.hidden = clear.hidden = !valid.length;
  }

  clear.addEventListener("click", () => {
    try { localStorage.removeItem(key); } catch {}
    render();
  });
  render();
})();
