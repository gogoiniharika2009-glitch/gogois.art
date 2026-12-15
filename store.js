(() => {
  "use strict";

  const CART_KEY = "gogois_cart_v1";
  const money = value => "₹" + Number(value || 0).toLocaleString("en-IN", {maximumFractionDigits:2});
  const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, ch => ({
    "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"
  }[ch]));

  let cart = [];
  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || "[]"); } catch { cart = []; }
  if (!Array.isArray(cart)) cart = [];

  const style = document.createElement("style");
  style.textContent = `
    .store-cart-button{border:1px solid var(--brown);background:transparent;color:var(--brown);padding:10px 15px;border-radius:3px;font:inherit}
    .store-add-button{display:block;width:100%;margin-top:12px;padding:11px 14px;background:var(--brown);color:#fff;border:0;border-radius:3px}
    .store-overlay{display:none;position:fixed;inset:0;background:#211b17a8;z-index:100;align-items:center;justify-content:center;padding:14px}
    .store-overlay.open{display:flex}
    .store-dialog{background:var(--white);border:1px solid var(--line);width:min(680px,100%);max-height:92vh;overflow:auto;padding:24px;position:relative}
    .store-dialog h2,.store-dialog h3{color:var(--brown)}
    .store-close{position:absolute;right:14px;top:10px;border:0;background:transparent;font-size:27px;color:var(--brown)}
    .store-cart-row{display:grid;grid-template-columns:65px 1fr auto;gap:12px;align-items:center;padding:13px 0;border-bottom:1px solid var(--line)}
    .store-cart-row img{width:65px;height:75px;object-fit:cover;background:#eee8df}
    .store-qty{display:flex;align-items:center;gap:8px}
    .store-qty button{border:1px solid var(--line);background:transparent;padding:4px 9px;color:var(--brown)}
    .store-total{display:flex;justify-content:space-between;padding:16px 0;font-weight:700;color:var(--brown)}
    .store-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:0 14px}
    .store-form-grid .wide{grid-column:1/-1}
    .store-note{font-size:12px;line-height:1.6;color:var(--muted)}
    .store-order-card{border:1px solid var(--line);padding:16px;margin:12px 0;background:var(--cream)}
    .store-order-actions{display:flex;gap:7px;flex-wrap:wrap;margin-top:12px}
    .store-order-actions select,.store-order-actions input{max-width:190px;margin:4px}
    .store-metrics{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px}
    .store-metric{background:var(--cream);border:1px solid var(--line);padding:13px}
    .store-metric strong{display:block;font-size:22px;color:var(--brown)}
    .store-admin-row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
    @media(max-width:600px){.store-dialog{padding:18px}.store-form-grid{grid-template-columns:1fr}.store-form-grid .wide{grid-column:auto}.store-metrics{grid-template-columns:repeat(2,minmax(0,1fr))}.store-cart-row{grid-template-columns:52px 1fr}.store-cart-row img{width:52px;height:62px}.store-cart-row .store-qty{grid-column:2}}
  `;
  document.head.append(style);

  const headerNav = document.getElementById("siteNav");
  const cartButton = document.createElement("button");
  cartButton.type = "button";
  cartButton.className = "store-cart-button";
  cartButton.id = "storeCartOpen";
  cartButton.addEventListener("click", openCart);
  headerNav.append(cartButton);

  const cartOverlay = document.createElement("div");
  cartOverlay.className = "store-overlay";
  cartOverlay.id = "storeCartOverlay";
  cartOverlay.innerHTML = `<div class="store-dialog" role="dialog" aria-modal="true" aria-labelledby="storeCartTitle">
    <button class="store-close" type="button" data-close-cart aria-label="Close">×</button>
    <h2 id="storeCartTitle">Your cart</h2><div id="storeCartItems"></div>
    <div class="store-total"><span>Subtotal</span><span id="storeCartTotal">₹0</span></div>
    <p class="store-note">Delivery charges and the final payable amount will be confirmed personally after you place your order.</p>
    <button class="primary" id="storeCheckoutStart" type="button">Continue to checkout</button>
    <p class="status" id="storeCartStatus" role="status"></p>
  </div>`;
  document.body.append(cartOverlay);

  const checkoutOverlay = document.createElement("div");
  checkoutOverlay.className = "store-overlay";
  checkoutOverlay.id = "storeCheckoutOverlay";
  checkoutOverlay.innerHTML = `<div class="store-dialog" role="dialog" aria-modal="true" aria-labelledby="storeCheckoutTitle">
    <button class="store-close" type="button" data-close-checkout aria-label="Close">×</button>
    <h2 id="storeCheckoutTitle">Delivery details</h2>
    <p class="store-note">No account is needed. Please enter the details needed to deliver your order.</p>
    <form id="storeCheckoutForm">
      <div class="store-form-grid">
        <div><label for="storeCustomerName">Full name</label><input id="storeCustomerName" maxlength="100" required autocomplete="name"></div>
        <div><label for="storeCustomerPhone">Phone number</label><input id="storeCustomerPhone" maxlength="25" required autocomplete="tel" inputmode="tel"></div>
        <div class="wide"><label for="storeCustomerAddress">Full delivery address</label><textarea id="storeCustomerAddress" maxlength="500" required autocomplete="street-address"></textarea></div>
        <div><label for="storeCustomerPin">PIN code</label><input id="storeCustomerPin" maxlength="12" required inputmode="numeric" autocomplete="postal-code"></div>
        <div class="wide"><label for="storeCustomerNote">Additional note (optional)</label><textarea id="storeCustomerNote" maxlength="1000" placeholder="Gift note, delivery instructions, etc."></textarea></div>
      </div>
      <p class="store-note">Orders outside Guwahati require 100% advance payment. For Guwahati, payment arrangements will be confirmed with you. Please wait for Gogoi's to confirm the final amount before paying.</p>
      <button class="primary" id="storePlaceOrder" type="submit">Place order</button>
      <p class="status" id="storeCheckoutStatus" role="status"></p>
    </form>
  </div>`;
  document.body.append(checkoutOverlay);

  function saveCart() {
    localStorage.setItem(CART_KEY, JSON.stringify(cart));
    updateCartButton();
  }
  function updateCartButton() {
    const count = cart.reduce((sum, item) => sum + item.quantity, 0);
    cartButton.textContent = "Cart (" + count + ")";
  }
  function openCart() {
    renderCart();
    cartOverlay.classList.add("open");
    document.body.style.overflow = "hidden";
  }
  function closeOverlay(overlay) {
    overlay.classList.remove("open");
    if (!document.querySelector(".store-overlay.open") && !document.getElementById("artworkModal")?.classList.contains("open")) {
      document.body.style.overflow = "";
    }
  }
  function renderCart() {
    const list = document.getElementById("storeCartItems");
    list.replaceChildren();
    let total = 0;
    cart = cart.filter(item => Number.isInteger(item.quantity) && item.quantity > 0 && item.id);
    cart.forEach(item => {
      total += Number(item.price) * item.quantity;
      const row = document.createElement("div");
      row.className = "store-cart-row";
      row.innerHTML = `<img src="${escapeHtml(item.image_url || "")}" alt="">
        <div><strong>${escapeHtml(item.title)}</strong><div class="store-note">${money(item.price)} each</div>
        <button type="button" class="secondary" data-remove="${escapeHtml(item.id)}">Remove</button></div>
        <div class="store-qty"><button type="button" data-minus="${escapeHtml(item.id)}">−</button><span>${item.quantity}</span><button type="button" data-plus="${escapeHtml(item.id)}">+</button></div>`;
      list.append(row);
    });
    if (!cart.length) list.innerHTML = '<p class="store-note">Your cart is empty. Explore the gallery to find something you love.</p>';
    document.getElementById("storeCartTotal").textContent = money(total);
    document.getElementById("storeCheckoutStart").disabled = !cart.length;
    saveCart();
  }
  cartOverlay.addEventListener("click", event => {
    if (event.target === cartOverlay || event.target.closest("[data-close-cart]")) closeOverlay(cartOverlay);
    const remove = event.target.closest("[data-remove]");
    const plus = event.target.closest("[data-plus]");
    const minus = event.target.closest("[data-minus]");
    if (remove) cart = cart.filter(item => item.id !== remove.dataset.remove);
    if (plus) cart = cart.map(item => item.id === plus.dataset.plus ? {...item,quantity:Math.min(50,item.quantity+1)} : item);
    if (minus) cart = cart.map(item => item.id === minus.dataset.minus ? {...item,quantity:item.quantity-1} : item).filter(item => item.quantity > 0);
    if (remove || plus || minus) renderCart();
  });
  checkoutOverlay.addEventListener("click", event => {
    if (event.target === checkoutOverlay || event.target.closest("[data-close-checkout]")) closeOverlay(checkoutOverlay);
  });
  document.getElementById("storeCheckoutStart").addEventListener("click", () => {
    if (!cart.length) return;
    closeOverlay(cartOverlay);
    checkoutOverlay.classList.add("open");
    document.body.style.overflow = "hidden";
  });

  function addToCart(art) {
    if (art.price === null || art.price === undefined || !Number.isFinite(Number(art.price))) {
      alert("Please contact Gogoi's on Instagram for the price of this creation.");
      return;
    }
    const existing = cart.find(item => item.id === art.id);
    if (existing) existing.quantity = Math.min(50, existing.quantity + 1);
    else cart.push({id:art.id,title:art.title,image_url:art.image_url,price:Number(art.price),quantity:1});
    saveCart();
    const status = document.getElementById("storeCartStatus");
    status.textContent = (art.title || "Item") + " added to your cart.";
    openCart();
  }

  const originalRenderGallery = window.renderGallery;
  if (typeof originalRenderGallery === "function") {
    window.renderGallery = function() {
      originalRenderGallery();
      document.querySelectorAll("#galleryGrid .art-card").forEach((card,index) => {
        const visible = (activeCategory === "All" ? currentArtworks : currentArtworks.filter(a => (a.category || "Other") === activeCategory)) || [];
        const art = visible[index];
        if (!art || card.querySelector(".store-add-button")) return;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "store-add-button";
        button.textContent = "Add to cart";
        button.addEventListener("click", event => { event.stopPropagation(); addToCart(art); });
        card.querySelector(".art-info")?.append(button);
      });
    };
  }

  const modalOrder = document.getElementById("modalArtOrder");
  if (modalOrder) {
    modalOrder.textContent = "Add to cart";
    modalOrder.removeAttribute("href");
    modalOrder.removeAttribute("target");
    modalOrder.addEventListener("click", event => {
      event.preventDefault();
      const title = document.getElementById("modalArtTitle").textContent;
      const art = (currentArtworks || []).find(item => item.title === title);
      if (art) { addToCart(art); document.getElementById("artworkModal").classList.remove("open"); }
    });
  }

  document.getElementById("storeCheckoutForm").addEventListener("submit", async event => {
    event.preventDefault();
    if (!cart.length) return;
    const button = document.getElementById("storePlaceOrder");
    const status = document.getElementById("storeCheckoutStatus");
    button.disabled = true;
    status.textContent = "Placing your order…";
    try {
      const items = cart.map(item => ({artwork_id:item.id,quantity:item.quantity}));
      const {data,error} = await db.rpc("submit_gogois_order", {
        p_customer_name:document.getElementById("storeCustomerName").value.trim(),
        p_phone:document.getElementById("storeCustomerPhone").value.trim(),
        p_address:document.getElementById("storeCustomerAddress").value.trim(),
        p_pincode:document.getElementById("storeCustomerPin").value.trim(),
        p_customer_note:document.getElementById("storeCustomerNote").value.trim(),
        p_items:items
      });
      if (error) throw error;
      const order = data || {};
      cart = [];
      saveCart();
      document.getElementById("storeCheckoutForm").reset();
      const instagram = instagramProfileUrl || "https://www.instagram.com/";
      status.innerHTML = "";
      const summary = document.createElement("div");
      summary.className = "store-order-card";
      summary.innerHTML = `<h3>Thank you for your order!</h3><p>Your Order ID is <strong>${escapeHtml(order.order_code || "submitted")}</strong>.</p><p>Items subtotal: <strong>${money(order.subtotal)}</strong></p><p>Payment status: Pending confirmation</p><p class="store-note">Gogoi's will contact you to confirm availability, delivery charges and the final amount. Please do not pay until the final amount is confirmed.</p>`;
      const contact = document.createElement("a");
      contact.className = "primary";
      contact.href = instagram;
      contact.target = "_blank";
      contact.rel = "noopener noreferrer";
      contact.textContent = "Contact Gogoi's on Instagram";
      summary.append(contact);
      document.getElementById("storeCheckoutSuccess")?.remove();
      summary.id = "storeCheckoutSuccess";
      document.getElementById("storeCheckoutForm").after(summary);
      button.disabled = false;
    } catch (error) {
      status.textContent = "We couldn't place the order: " + (error.message || "Please try again.");
      button.disabled = false;
    }
  });

  async function loadStoreOrders() {
    const host = document.getElementById("storeOrdersList");
    if (!host) return;
    host.textContent = "Loading orders…";
    const {data,error} = await db.from("orders").select("*,order_items(*)").order("created_at",{ascending:false});
    if (error) { host.textContent = "Couldn't load orders: " + error.message; return; }
    host.replaceChildren();
    const orders = data || [];
    const counts = {
      total:orders.length,
      pending:orders.filter(o=>o.payment_status==="pending").length,
      paid:orders.filter(o=>o.payment_status==="paid").length,
      preparing:orders.filter(o=>["preparing","shipped"].includes(o.order_status)).length
    };
    const metrics=document.createElement("div");
    metrics.className="store-metrics";
    [["Total orders",counts.total],["Pending payment",counts.pending],["Paid",counts.paid],["In progress",counts.preparing]].forEach(([label,value])=>{
      const el=document.createElement("div");el.className="store-metric";el.innerHTML=`<span>${label}</span><strong>${value}</strong>`;metrics.append(el);
    });
    host.append(metrics);
    if(!orders.length){host.append(Object.assign(document.createElement("p"),{textContent:"No orders yet."}));return;}
    orders.forEach(order=>{
      const card=document.createElement("article");card.className="store-order-card";
      const items=(order.order_items||[]).map(i=>`${escapeHtml(i.artwork_title)} × ${i.quantity} — ${money(i.line_total)}`).join("<br>");
      card.innerHTML=`<div class="store-admin-row"><strong>${escapeHtml(order.order_code)}</strong><span>${new Date(order.created_at).toLocaleString("en-IN")}</span></div>
        <p><strong>${escapeHtml(order.customer_name)}</strong> · ${escapeHtml(order.phone)}<br>${escapeHtml(order.address)} · PIN ${escapeHtml(order.pincode)}</p>
        <p>${items}</p><p>Subtotal: ${money(order.subtotal)} · Delivery: ${money(order.delivery_charge)} · Final: ${order.final_amount==null?"Not set":money(order.final_amount)}</p>
        <p>Payment: <strong>${escapeHtml(order.payment_status)}</strong> · Order: <strong>${escapeHtml(order.order_status)}</strong></p>
        ${order.customer_note?'<p>Customer note: '+escapeHtml(order.customer_note)+'</p>':""}
        <div class="store-order-actions">
          <label>Delivery charge <input type="number" min="0" step="0.01" data-delivery value="${Number(order.delivery_charge)}"></label>
          <label>Final amount <input type="number" min="0" step="0.01" data-final value="${order.final_amount==null?"":Number(order.final_amount)}"></label>
          <label>Payment <select data-payment><option value="pending">Pending</option><option value="paid">Paid</option><option value="refunded">Refunded</option></select></label>
          <label>Order status <select data-status><option>new</option><option>confirmed</option><option>preparing</option><option>shipped</option><option>completed</option><option>cancelled</option></select></label>
          <button type="button" class="primary" data-save>Save update</button>
          <button type="button" class="secondary" data-label>Print label</button>
        </div>
        <label>Private admin note<textarea data-note maxlength="2000">${escapeHtml(order.admin_note||"")}</textarea></label>`;
      card.querySelector("[data-payment]").value=order.payment_status;
      card.querySelector("[data-status]").value=order.order_status;
      card.querySelector("[data-save]").addEventListener("click",async()=>{
        const delivery=Number(card.querySelector("[data-delivery]").value||0);
        const finalValue=card.querySelector("[data-final]").value;
        const update={delivery_charge:delivery,final_amount:finalValue===""?null:Number(finalValue),payment_status:card.querySelector("[data-payment]").value,order_status:card.querySelector("[data-status]").value,admin_note:card.querySelector("[data-note]").value,updated_at:new Date().toISOString()};
        const {error}=await db.from("orders").update(update).eq("id",order.id);
        if(error){alert("Couldn't update order: "+error.message);return;}
        await loadStoreOrders();
      });
      card.querySelector("[data-label]").addEventListener("click",()=>printShippingLabel(order));
      host.append(card);
    });
  }

  function printShippingLabel(order) {
    const label=window.open("","_blank","width=700,height=800");
    if(!label){alert("Please allow pop-ups to print the shipping label.");return;}
    label.document.write(`<!doctype html><html><head><title>Shipping label ${escapeHtml(order.order_code)}</title><style>
      @page{size:A6;margin:8mm}body{font:12px Arial,sans-serif;color:#222;margin:0}.label{border:1px solid #777;padding:14px;min-height:120mm}.brand{font: bold 23px Georgia;margin-bottom:4px}.small{font-size:10px;color:#555}.rule{border-top:1px solid #aaa;margin:12px 0}.to{font-size:18px;font-weight:bold;margin:8px 0}.address{font-size:14px;line-height:1.55;white-space:pre-wrap}.order{font-size:13px;font-weight:bold}.footer{margin-top:28px;font:italic 11px Georgia}
    </style></head><body><div class="label"><div class="brand">Gogoi's</div><div class="small">ART · CRAFT · HANDMADE</div><div class="rule"></div><div class="small">SHIP TO</div><div class="to">${escapeHtml(order.customer_name)}</div><div class="address">${escapeHtml(order.address)}<br>PIN: ${escapeHtml(order.pincode)}<br>Phone: ${escapeHtml(order.phone)}</div><div class="rule"></div><div class="order">ORDER: ${escapeHtml(order.order_code)}</div><div class="order">PAYMENT: ${escapeHtml(order.payment_status==="paid"?"PREPAID":"PAYMENT PENDING — VERIFY")}</div><div class="footer">Made with care, packed for you.</div></div><script>window.onload=()=>window.print()<\/script></body></html>`);
    label.document.close();
  }

  const originalShowDashboard = showDashboard;
  if (typeof originalShowDashboard === "function") {
    showDashboard = async function() {
      await originalShowDashboard();
      if (!document.getElementById("storeOrdersBox")) {
        const box=document.createElement("div");box.className="admin-box";box.id="storeOrdersBox";
        box.innerHTML='<h3>Customer orders</h3><p>Review new orders, confirm delivery charges and verify payments manually.</p><div id="storeOrdersList">Loading orders…</div>';
        document.getElementById("dashboard").prepend(box);
      }
      await loadStoreOrders();
    };
  }

  updateCartButton();
})();
