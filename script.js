
/*
  gogois.art
  Supabase connection settings
*/

const SUPABASE_URL = "YOUR_SUPABASE_PROJECT_URL";
const SUPABASE_ANON_KEY = "YOUR_SUPABASE_ANON_KEY";

const configured =
    SUPABASE_URL.startsWith("https://") &&
    !SUPABASE_URL.includes("YOUR_") &&
    !SUPABASE_ANON_KEY.includes("YOUR_");

const db = configured
    ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
    : null;

let products = [];
let currentCategory = "All";
let instagramURL = "https://www.instagram.com/";

// Helpers
const $ = id => document.getElementById(id);

function escapeHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function message(text) {
    $("admin-message").textContent = text;
}

function formatPrice(price) {
    return price === null || price === undefined || price === ""
        ? ""
        : "₹" + Number(price).toLocaleString("en-IN");
}

// Load website settings
async function loadSettings() {
    if (!db) return;

    const { data, error } = await db
        .from("site_settings")
        .select("*")
        .eq("id", 1)
        .maybeSingle();

    if (error) {
        console.error(error);
        return;
    }

    if (!data) return;

    instagramURL = data.instagram_url || instagramURL;

    $("about-text").textContent = data.about_text || "";
    $("instagram-button").href = instagramURL;

    $("instagram-qr").src =
        "https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=" +
        encodeURIComponent(instagramURL);

    if (data.tagline) {
        document.querySelector(".hero h1").textContent = data.tagline;
    }

    $("setting-instagram").value = data.instagram_url || "";
    $("setting-about").value = data.about_text || "";
    $("setting-tagline").value = data.tagline || "";
}

// Load published products
async function loadProducts() {
    if (!db) {
        $("product-grid").innerHTML =
            '<p class="loading">Connect Supabase to publish your creations.</p>';
        return;
    }

    const { data, error } = await db
        .from("products")
        .select("*")
        .eq("published", true)
        .order("created_at", { ascending: false });

    if (error) {
        console.error(error);
        $("product-grid").textContent =
            "Could not load creations. Please try again later.";
        return;
    }

    products = data || [];
    renderProducts();
}

function renderProducts() {
    const search = $("search").value.toLowerCase();

    const filtered = products.filter(product => {
        const matchesCategory =
            currentCategory === "All" ||
            product.category.toLowerCase() === currentCategory.toLowerCase();

        const matchesSearch =
            product.title.toLowerCase().includes(search) ||
            (product.description || "").toLowerCase().includes(search) ||
            product.category.toLowerCase().includes(search);

        return matchesCategory && matchesSearch;
    });

    const grid = $("product-grid");
    grid.replaceChildren();

    if (!filtered.length) {
        grid.textContent = "No creations found. Check back soon ♡";
        return;
    }

    filtered.forEach(product => {
        const card = document.createElement("article");
        card.className = "product-card";

        const img = document.createElement("img");
        img.src = product.image_url;
        img.alt = product.title;
        img.loading = "lazy";

        const title = document.createElement("h3");
        title.textContent = product.title;

        const description = document.createElement("p");
        description.textContent = product.category;

        card.append(img, title, description);

        if (product.price !== null && product.price !== undefined) {
            const price = document.createElement("p");
            price.className = "product-price";
            price.textContent = formatPrice(product.price);
            card.append(price);
        }

        card.addEventListener("click", () => openProduct(product));
        grid.append(card);
    });
}

// Category filters
$("filters").addEventListener("click", event => {
    const button = event.target.closest(".filter");
    if (!button) return;

    document.querySelectorAll(".filter").forEach(item =>
        item.classList.remove("active")
    );

    button.classList.add("active");
    currentCategory = button.dataset.category;
    renderProducts();
});

$("search").addEventListener("input", renderProducts);

// Product details
function openProduct(product) {
    $("modal-image").src = product.image_url;
    $("modal-image").alt = product.title;
    $("modal-category").textContent = product.category;
    $("modal-title").textContent = product.title;
    $("modal-description").textContent = product.description || "";
    $("modal-price").textContent = formatPrice(product.price);

    const orderMessage =
        "Hello! I'm interested in " + product.title + ".";

    $("modal-order").href =
        instagramURL.replace(/\/?$/, "/") +
        "?text=" + encodeURIComponent(orderMessage);

    $("product-modal").classList.add("open");
}

$("close-modal").addEventListener("click", () =>
    $("product-modal").classList.remove("open")
);

$("product-modal").addEventListener("click", event => {
    if (event.target === $("product-modal")) {
        $("product-modal").classList.remove("open");
    }
});

// Admin navigation
function showAdmin() {
    location.hash = "admin";
}

function hideAdmin() {
    location.hash = "home";
}

function syncAdminRoute() {
    $("admin-page").classList.toggle("open", location.hash === "#admin");
}

window.addEventListener("hashchange", syncAdminRoute);
syncAdminRoute();

$("admin-back").addEventListener("click", hideAdmin);

// Admin tabs
document.querySelectorAll(".tab").forEach(button => {
    button.addEventListener("click", () => {
        document.querySelectorAll(".tab").forEach(tab =>
            tab.classList.remove("active")
        );

        button.classList.add("active");

        $("manage-tab").hidden = button.dataset.tab !== "manage";
        $("settings-tab").hidden = button.dataset.tab !== "settings";
    });
});

// Authentication
async function checkAdmin() {
    if (!db) {
        $("login-panel").hidden = false;
        message("Connect Supabase before using the admin dashboard.");
        return;
    }

    const { data: { session } } = await db.auth.getSession();

    if (!session) {
        $("login-panel").hidden = false;
        $("dashboard").hidden = true;
        return;
    }

    const { data: admin, error } = await db
        .from("admin_users")
        .select("user_id")
        .eq("user_id", session.user.id)
        .maybeSingle();

    if (error || !admin) {
        await db.auth.signOut();
        $("login-panel").hidden = false;
        $("dashboard").hidden = true;
        message("This account does not have administrator access.");
        return;
    }

    $("login-panel").hidden = true;
    $("dashboard").hidden = false;

    await loadAdminProducts();
    await loadSettings();
}

$("login-form").addEventListener("submit", async event => {
    event.preventDefault();
    if (!db) return message("Supabase is not configured.");

    const { error } = await db.auth.signInWithPassword({
        email: $("admin-email").value,
        password: $("admin-password").value
    });

    if (error) return message(error.message);

    await checkAdmin();
});

$("logout").addEventListener("click", async () => {
    await db.auth.signOut();
    $("dashboard").hidden = true;
    $("login-panel").hidden = false;
    message("You have signed out.");
});

if (db) {
    db.auth.onAuthStateChange(() => {
        if (location.hash === "#admin") {
            setTimeout(checkAdmin, 0);
        }
    });
}

// Upload image
async function uploadImage(file) {
    if (!file) return null;

    if (!file.type.startsWith("image/")) {
        throw new Error("Please select an image file.");
    }

    if (file.size > 5 * 1024 * 1024) {
        throw new Error("Image must be smaller than 5 MB.");
    }

    const extension = file.name.split(".").pop().toLowerCase();
    const filePath = crypto.randomUUID() + "." + extension;

    const { error } = await db.storage
        .from("art-images")
        .upload(filePath, file, { upsert: false });

    if (error) throw error;

    const { data } = db.storage
        .from("art-images")
        .getPublicUrl(filePath);

    return data.publicUrl;
}

// Save product
$("product-form").addEventListener("submit", async event => {
    event.preventDefault();

    if (!db) return message("Connect Supabase first.");

    const button = event.submitter;
    button.disabled = true;
    message("Saving creation...");

    try {
        const id = $("product-id").value;
        const file = $("product-image").files[0];

        let imageURL = $("product-form").dataset.existingImage || "";

        if (file) {
            imageURL = await uploadImage(file);
        }

        if (!imageURL) {
            throw new Error("Please select a product image.");
        }

        const priceValue = $("product-price").value;

        const record = {
            title: $("product-title").value.trim(),
            description: $("product-description").value.trim(),
            category: $("product-category").value.trim(),
            price: priceValue === "" ? null : Number(priceValue),
            image_url: imageURL,
            published: $("product-published").checked
        };

        const result = id
            ? await db.from("products").update(record).eq("id", id)
            : await db.from("products").insert(record);

        if (result.error) throw result.error;

        $("product-form").reset();
        $("product-id").value = "";
        delete $("product-form").dataset.existingImage;

        message("Creation saved successfully!");
        await loadProducts();
        await loadAdminProducts();

    } catch (error) {
        message(error.message);
    } finally {
        button.disabled = false;
    }
});

// Admin product list
async function loadAdminProducts() {
    const { data, error } = await db
        .from("products")
        .select("*")
        .order("created_at", { ascending: false });

    if (error) return message(error.message);

    const container = $("admin-products");
    container.replaceChildren();

    (data || []).forEach(product => {
        const row = document.createElement("div");
        row.className = "admin-product";

        const img = document.createElement("img");
        img.src = product.image_url;
        img.alt = "";

        const info = document.createElement("div");
        info.className = "admin-product-info";

        const title = document.createElement("strong");
        title.textContent = product.title;

        const status = document.createElement("p");
        status.textContent = product.published ? "Published" : "Draft";

        info.append(title, status);

        const edit = document.createElement("button");
        edit.textContent = "Edit";
        edit.addEventListener("click", () => editProduct(product));

        const remove = document.createElement("button");
        remove.textContent = "Delete";
        remove.addEventListener("click", () => deleteProduct(product));

        row.append(img, info, edit, remove);
        container.append(row);
    });
}

function editProduct(product) {
    $("product-id").value = product.id;
    $("product-title").value = product.title;
    $("product-description").value = product.description || "";
    $("product-category").value = product.category;
    $("product-price").value = product.price ?? "";
    $("product-published").checked = product.published;
    $("product-form").dataset.existingImage = product.image_url;

    $("product-form").scrollIntoView({ behavior: "smooth" });
    message("Editing " + product.title + ". Select a new image only if you want to replace it.");
}

async function deleteProduct(product) {
    if (!confirm("Delete " + product.title + "?")) return;

    const { error } = await db
        .from("products")
        .delete()
        .eq("id", product.id);

    if (error) return message(error.message);

    message("Creation deleted.");
    await loadProducts();
    await loadAdminProducts();
}

$("cancel-edit").addEventListener("click", () => {
    $("product-form").reset();
    $("product-id").value = "";
    delete $("product-form").dataset.existingImage;
    message("Form cleared.");
});

// Save website settings
$("settings-form").addEventListener("submit", async event => {
    event.preventDefault();

    if (!db) return message("Supabase is not configured.");

    const url = $("setting-instagram").value.trim();

    if (url && !/^https:\/\/(www\.)?instagram\.com\//i.test(url)) {
        return message("Please enter a valid Instagram profile URL.");
    }

    const record = {
        id: 1,
        instagram_url: url || "https://www.instagram.com/",
        about_text: $("setting-about").value,
        tagline: $("setting-tagline").value
    };

    const { error } = await db
        .from("site_settings")
        .upsert(record);

    if (error) return message(error.message);

    await loadSettings();
    message("Website settings saved!");
});

// Start website
async function startWebsite() {
    if (!db) {
        $("product-grid").textContent =
            "Your gallery will appear here once cloud storage is connected.";
        return;
    }

    await Promise.all([loadSettings(), loadProducts()]);

    if (location.hash === "#admin") {
        await checkAdmin();
    }
}

startWebsite();
