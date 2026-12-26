// ==========================================
// SMART SHOP MANAGER - COMPLETE SCRIPT.JS
// Firebase SDK 13.0.0
// ==========================================

import { db, auth } from "./firebase.js";

import {
    collection,
    addDoc,
    getDocs,
    getDoc,
    doc,
    setDoc,
    updateDoc,
    deleteDoc,
    runTransaction,
    serverTimestamp,
    query,
    where,
    writeBatch
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-firestore.js";

import {
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/13.0.0/firebase-auth.js";


// ==========================================
// 1. GLOBAL VARIABLES
// ==========================================

let currentUser = null;

let products = [];
let customers = [];
let sales = [];
let paymentRecords = [];

let currentSale = {
    productId: "",
    product: "",
    quantity: 0,
    originalAmount: 0,
    sellingDate: ""
};


// ==========================================
// 2. COMMON FUNCTIONS
// ==========================================

function userCollection(name) {
    if (!currentUser) {
        throw new Error("Please login first.");
    }

    return collection(db, "users", currentUser.uid, name);
}

function userDocument(name, id) {
    if (!currentUser) {
        throw new Error("Please login first.");
    }

    return doc(db, "users", currentUser.uid, name, id);
}

function money(value) {
    return Number(value || 0).toFixed(2);
}

function formatDate(date) {
    if (!date) return "-";

    const parts = String(date).split("-");

    if (parts.length === 3) {
        return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }

    return date;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, character => {
        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        };

        return entities[character];
    });
}

function showMessage(id, message, color = "red") {
    const element = document.getElementById(id);

    if (element) {
        element.textContent = message;
        element.style.color = color;
    }
}

function getCustomerById(id) {
    return customers.find(customer => customer.id === id);
}

function getProductById(id) {
    return products.find(product => product.id === id);
}

function getSaleAmounts(sale) {
    const original = Number(
        sale.originalAmount ?? sale.totalAmount ?? 0
    );

    const final = Number(
        sale.finalAmount ?? sale.totalAmount ?? original
    );

    const paid = Number(sale.paidAmount || 0);

    const pending = Number(
        sale.pendingAmount ?? (final - paid)
    );

    return { original, final, paid, pending };
}


// ==========================================
// 3. LOGIN / REGISTER / LOGOUT
// ==========================================

window.showRegister = function () {
    document.getElementById("loginSection").style.display = "none";
    document.getElementById("registerSection").style.display = "block";
};

window.showLogin = function () {
    document.getElementById("registerSection").style.display = "none";
    document.getElementById("loginSection").style.display = "block";
};

window.registerUser = async function () {
    const username = document.getElementById("registerUsername").value.trim();
    const email = document.getElementById("registerEmail").value.trim();
    const password = document.getElementById("registerPassword").value;

    if (!username || !email || !password) {
        showMessage("registerMessage", "Please fill all fields.");
        return;
    }

    if (password.length < 6) {
        showMessage("registerMessage", "Password must contain at least 6 characters.");
        return;
    }

    try {
        const result = await createUserWithEmailAndPassword(
            auth,
            email,
            password
        );

        await setDoc(doc(db, "users", result.user.uid), {
            username,
            email,
            createdAt: serverTimestamp()
        });

        alert("Registration successful! Please login.");

        document.getElementById("registerUsername").value = "";
        document.getElementById("registerEmail").value = "";
        document.getElementById("registerPassword").value = "";

        await signOut(auth);
        window.showLogin();

    } catch (error) {
        showMessage("registerMessage", error.message);
    }
};

window.loginUser = async function () {
    const email = document.getElementById("loginEmail").value.trim();
    const password = document.getElementById("loginPassword").value;

    if (!email || !password) {
        showMessage("loginMessage", "Please enter email and password.");
        return;
    }

    try {
        await signInWithEmailAndPassword(auth, email, password);
        showMessage("loginMessage", "Login successful!", "green");

    } catch (error) {
        showMessage("loginMessage", error.message);
    }
};

window.logoutUser = async function () {
    try {
        await signOut(auth);
    } catch (error) {
        alert("Logout error: " + error.message);
    }
};


// ==========================================
// 4. ADD PRODUCT
// ==========================================

window.addProduct = async function () {
    if (!currentUser) return;

    const name = document.getElementById("productName").value.trim();
    const brand = document.getElementById("brandName").value.trim();
    const quantity = Number(document.getElementById("quantity").value);
    const price = Number(document.getElementById("price").value);
    const productDate = document.getElementById("productDate").value;

    if (!name || !brand || !productDate ||
        document.getElementById("quantity").value === "" ||
        document.getElementById("price").value === "") {
        alert("Please fill all product details.");
        return;
    }

    if (!Number.isFinite(quantity) || quantity < 0 ||
        !Number.isFinite(price) || price < 0) {
        alert("Enter valid quantity and price.");
        return;
    }

    try {
        await addDoc(userCollection("products"), {
            name,
            brand,
            quantity,
            price,
            productDate,
            createdAt: serverTimestamp()
        });

        alert("Product added successfully!");

        document.getElementById("productName").value = "";
        document.getElementById("brandName").value = "";
        document.getElementById("quantity").value = "";
        document.getElementById("price").value = "";
        document.getElementById("productDate").value = "";

        await loadAllData();

    } catch (error) {
        alert("Error adding product: " + error.message);
    }
};


// ==========================================
// 5. LOAD PRODUCTS
// ==========================================

async function loadProducts() {
    if (!currentUser) return;

    const snapshot = await getDocs(userCollection("products"));

    products = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    const productList = document.getElementById("productList");
    const sellDropdown = document.getElementById("sellName");

    if (productList) productList.innerHTML = "";

    if (sellDropdown) {
        sellDropdown.innerHTML = `<option value="">Select Product</option>`;
    }

    products.forEach(product => {
        if (sellDropdown) {
            sellDropdown.innerHTML += `
                <option value="${escapeHTML(product.id)}">
                    ${escapeHTML(product.name)} - ₹${money(product.price)}
                </option>
            `;
        }

        if (productList) {
            productList.innerHTML += `
                <tr>
                    <td>${escapeHTML(product.name)}</td>
                    <td>${escapeHTML(product.brand)}</td>
                    <td>${escapeHTML(product.quantity)}</td>
                    <td>₹${money(product.price)}</td>
                    <td>
                        <button onclick="editProduct('${product.id}')">Edit</button>
                        <button onclick="deleteProduct('${product.id}')">Delete</button>
                    </td>
                </tr>
            `;
        }
    });

    updateDashboard();
}


// ==========================================
// 6. EDIT PRODUCT
// ==========================================

window.editProduct = async function (productId) {
    const product = getProductById(productId);

    if (!product) {
        alert("Product not found.");
        return;
    }

    const name = prompt("Enter product name:", product.name);
    if (name === null) return;

    const brand = prompt("Enter brand name:", product.brand);
    if (brand === null) return;

    const quantityText = prompt("Enter quantity:", product.quantity);
    if (quantityText === null) return;

    const priceText = prompt("Enter price:", product.price);
    if (priceText === null) return;

    const date = prompt(
        "Enter product date (YYYY-MM-DD):",
        product.productDate || ""
    );

    if (date === null) return;

    const quantity = Number(quantityText);
    const price = Number(priceText);

    if (!name.trim() || !brand.trim() ||
        !Number.isFinite(quantity) || quantity < 0 ||
        !Number.isFinite(price) || price < 0) {
        alert("Enter valid product details.");
        return;
    }

    try {
        await updateDoc(userDocument("products", productId), {
            name: name.trim(),
            brand: brand.trim(),
            quantity,
            price,
            productDate: date
        });

        alert("Product updated successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error updating product: " + error.message);
    }
};


// ==========================================
// 7. DELETE PRODUCT
// ==========================================

window.deleteProduct = async function (productId) {
    const product = getProductById(productId);

    if (!product) return;

    if (!confirm(`Are you sure you want to delete ${product.name}?`)) {
        return;
    }

    try {
        await deleteDoc(userDocument("products", productId));

        alert("Product deleted successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error deleting product: " + error.message);
    }
};


// ==========================================
// 8. SELECT PRODUCT FOR PURCHASE
// ==========================================

// Automatically calculate amount when product or quantity changes
window.updatePurchaseAmount = function () {
    const productId = document.getElementById("sellName").value;
    const quantityText = document.getElementById("sellQuantity").value;

    // Reset previously selected purchase
    currentSale = {
        productId: "",
        product: "",
        quantity: 0,
        originalAmount: 0,
        sellingDate: ""
    };

    const totalField = document.getElementById("totalAmount");

    if (!productId || quantityText === "") {
        totalField.value = "";
        window.updatePaymentCalculation();
        return;
    }

    const product = getProductById(productId);
    const quantity = Number(quantityText);

    if (!product || !Number.isFinite(quantity) || quantity <= 0) {
        totalField.value = "";
        window.updatePaymentCalculation();
        return;
    }

    const originalAmount = quantity * Number(product.price);

    totalField.value = money(originalAmount);

    window.updatePaymentCalculation();
};


// Confirm product and stock before saving purchase
window.sellProduct = function () {
    const productId = document.getElementById("sellName").value;
    const quantityText = document.getElementById("sellQuantity").value;
    const sellingDate = document.getElementById("sellingDate").value;

    const quantity = Number(quantityText);

    if (!productId || !sellingDate || quantityText === "" ||
        !Number.isFinite(quantity) || quantity <= 0) {
        showMessage(
            "saleMessage",
            "Select product, enter valid quantity and purchase date."
        );
        return;
    }

    const product = getProductById(productId);

    if (!product) {
        showMessage("saleMessage", "Product not found.");
        return;
    }

    if (quantity > Number(product.quantity)) {
        showMessage("saleMessage", "Not enough stock available.");
        return;
    }

    currentSale = {
        productId: product.id,
        product: product.name,
        quantity: quantity,
        originalAmount: quantity * Number(product.price),
        sellingDate: sellingDate
    };

    document.getElementById("totalAmount").value =
        money(currentSale.originalAmount);

    window.updatePaymentCalculation();

    showMessage(
        "saleMessage",
        "Product selected. Complete payment details and save purchase.",
        "green"
    );
};


// ==========================================
// 9. PAYMENT CALCULATION
// ==========================================

window.updatePaymentCalculation = function () {
    const original = Number(
        document.getElementById("totalAmount").value
    ) || 0;

    const discountText =
        document.getElementById("discountAmount").value;

    const paidText =
        document.getElementById("paidAmount").value;

    const discount = discountText === "" ? 0 : Number(discountText);
    const paid = paidText === "" ? 0 : Number(paidText);

    const finalAmount = original - discount;

    const finalField = document.getElementById("finalAmount");
    const pendingField = document.getElementById("pendingAmount");

    if (discount < 0 || discount > original) {
        finalField.value = "";
        pendingField.value = "";
        showMessage(
            "saleMessage",
            "Discount cannot be negative or greater than Total Amount."
        );
        return;
    }

    finalField.value = money(finalAmount);

    if (!Number.isFinite(paid) || paid < 0 || paid > finalAmount) {
        pendingField.value = "";
        showMessage(
            "saleMessage",
            "Paid Amount must be between 0 and Final Amount."
        );
        return;
    }

    const pending = finalAmount - paid;

    pendingField.value = money(pending);
    showMessage("saleMessage", "");
};


// ==========================================
// 10. ADD CUSTOMER
// ==========================================

window.addCustomer = async function () {
    const name = document.getElementById("newCustomer").value.trim();
    const mobile = document.getElementById("mobileNumber").value.trim();

    if (!name || !mobile) {
        alert("Enter customer name and mobile number.");
        return;
    }

    try {
        await addDoc(userCollection("customers"), {
            name,
            mobile,
            totalPurchase: 0,
            totalPaid: 0,
            pendingBalance: 0,
            createdAt: serverTimestamp()
        });

        alert("Customer added successfully!");

        document.getElementById("newCustomer").value = "";
        document.getElementById("mobileNumber").value = "";

        await loadAllData();

    } catch (error) {
        alert("Error adding customer: " + error.message);
    }
};


// ==========================================
// 11. LOAD CUSTOMERS
// ==========================================

async function loadCustomers() {
    if (!currentUser) return;

    const snapshot = await getDocs(userCollection("customers"));

    customers = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    const customerList = document.getElementById("customerList");
    const customerDropdown = document.getElementById("customerName");

    if (customerList) customerList.innerHTML = "";

    if (customerDropdown) {
        customerDropdown.innerHTML =
            `<option value="">Select Customer</option>`;
    }

    customers.forEach(customer => {
        if (customerDropdown) {
            customerDropdown.innerHTML += `
                <option value="${escapeHTML(customer.id)}">
                    ${escapeHTML(customer.name)}
                </option>
            `;
        }

        if (customerList) {
            customerList.innerHTML += `
                <tr>
                    <td>${escapeHTML(customer.name)}</td>
                    <td>${escapeHTML(customer.mobile)}</td>
                    <td>₹${money(customer.totalPurchase)}</td>
                    <td>₹${money(customer.totalPaid)}</td>
                    <td>₹${money(customer.pendingBalance)}</td>
                    <td>
                        <button onclick="editCustomer('${customer.id}')">Edit</button>
                        <button onclick="deleteCustomer('${customer.id}')">Delete</button>
                    </td>
                </tr>
            `;
        }
    });
}


// ==========================================
// 12. EDIT CUSTOMER
// ==========================================

window.editCustomer = async function (customerId) {
    const customer = getCustomerById(customerId);

    if (!customer) return;

    const name = prompt("Enter customer name:", customer.name);
    if (name === null) return;

    const mobile = prompt("Enter mobile number:", customer.mobile);
    if (mobile === null) return;

    if (!name.trim() || !mobile.trim()) {
        alert("Enter valid customer details.");
        return;
    }

    try {
        const salesSnapshot = await getDocs(
            query(
                userCollection("sales"),
                where("customerId", "==", customerId)
            )
        );

        const paymentsSnapshot = await getDocs(
            query(
                userCollection("paymentRecords"),
                where("customerId", "==", customerId)
            )
        );

        const batch = writeBatch(db);

        batch.update(userDocument("customers", customerId), {
            name: name.trim(),
            mobile: mobile.trim()
        });

        salesSnapshot.forEach(item => {
            batch.update(userDocument("sales", item.id), {
                customerName: name.trim(),
                mobile: mobile.trim()
            });
        });

        paymentsSnapshot.forEach(item => {
            batch.update(userDocument("paymentRecords", item.id), {
                customerName: name.trim()
            });
        });

        await batch.commit();

        alert("Customer updated successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error updating customer: " + error.message);
    }
};


// ==========================================
// 13. DELETE CUSTOMER
// ==========================================

window.deleteCustomer = async function (customerId) {
    const customer = getCustomerById(customerId);

    if (!customer) return;

    try {
        const snapshot = await getDocs(
            query(
                userCollection("sales"),
                where("customerId", "==", customerId)
            )
        );

        if (!snapshot.empty) {
            alert(
                "This customer has purchase history. Edit the customer instead of deleting."
            );
            return;
        }

        if (!confirm(`Delete customer ${customer.name}?`)) return;

        await deleteDoc(userDocument("customers", customerId));

        alert("Customer deleted successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error deleting customer: " + error.message);
    }
};


// ==========================================
// 14. SAVE PURCHASE / INITIAL PAYMENT
// ==========================================

window.addPayment = async function () {
    if (!currentUser) return;

    if (!currentSale.productId) {
        alert("First select a product using the Select Product button.");
        return;
    }

    const customerId = document.getElementById("customerName").value;

    const discount = Number(
        document.getElementById("discountAmount").value
    ) || 0;

    const paid = Number(
        document.getElementById("paidAmount").value
    ) || 0;

    const paymentDate =
        document.getElementById("initialPaymentDate").value;

    const originalAmount = currentSale.originalAmount;
    const finalAmount = originalAmount - discount;
    const pending = finalAmount - paid;

    if (!customerId) {
        alert("Please select a customer.");
        return;
    }

    if (discount < 0 || discount > originalAmount) {
        alert("Enter a valid discount amount.");
        return;
    }

    if (paid < 0 || paid > finalAmount) {
        alert("Paid amount cannot be greater than final amount.");
        return;
    }

    if (paid > 0 && !paymentDate) {
        alert("Please select the payment date.");
        return;
    }

    const saleRef = doc(userCollection("sales"));
    const paymentRef = paid > 0
        ? doc(userCollection("paymentRecords"))
        : null;

    try {
        await runTransaction(db, async transaction => {
            const productRef = userDocument(
                "products",
                currentSale.productId
            );

            const customerRef = userDocument(
                "customers",
                customerId
            );

            const productSnapshot = await transaction.get(productRef);
            const customerSnapshot = await transaction.get(customerRef);

            if (!productSnapshot.exists()) {
                throw new Error("Product no longer exists.");
            }

            if (!customerSnapshot.exists()) {
                throw new Error("Customer no longer exists.");
            }

            const productData = productSnapshot.data();
            const customerData = customerSnapshot.data();

            if (Number(productData.quantity) < currentSale.quantity) {
                throw new Error("Not enough stock available.");
            }

            transaction.update(productRef, {
                quantity:
                    Number(productData.quantity) - currentSale.quantity
            });

            transaction.update(customerRef, {
                totalPurchase:
                    Number(customerData.totalPurchase || 0) + finalAmount,

                totalPaid:
                    Number(customerData.totalPaid || 0) + paid,

                pendingBalance:
                    Number(customerData.pendingBalance || 0) + pending
            });

            transaction.set(saleRef, {
                productId: currentSale.productId,
                customerId,
                customerName: customerData.name,
                mobile: customerData.mobile,

                product: currentSale.product,
                quantity: currentSale.quantity,

                originalAmount,
                discountAmount: discount,
                finalAmount,

                paidAmount: paid,
                pendingAmount: pending,

                sellingDate: currentSale.sellingDate,
                createdAt: serverTimestamp()
            });

            if (paymentRef) {
                transaction.set(paymentRef, {
                    saleId: saleRef.id,
                    customerId,
                    customerName: customerData.name,
                    product: currentSale.product,
                    purchaseDate: currentSale.sellingDate,
                    amount: paid,
                    paymentDate,
                    createdAt: serverTimestamp()
                });
            }
        });

        alert("Purchase saved successfully!");

        clearSaleFields();
        await loadAllData();

    } catch (error) {
        alert("Error saving purchase: " + error.message);
    }
};


// ==========================================
// 15. CLEAR PURCHASE FIELDS
// ==========================================

function clearSaleFields() {
    currentSale = {
        productId: "",
        product: "",
        quantity: 0,
        originalAmount: 0,
        sellingDate: ""
    };

    const ids = [
        "sellName",
        "sellQuantity",
        "sellingDate",
        "customerName",
        "totalAmount",
        "discountAmount",
        "finalAmount",
        "paidAmount",
        "initialPaymentDate",
        "pendingAmount"
    ];

    ids.forEach(id => {
        const element = document.getElementById(id);
        if (element) element.value = "";
    });

    showMessage("saleMessage", "");
}


// ==========================================
// 16. LOAD SALES / PURCHASE HISTORY
// ==========================================

async function loadPayments() {
    if (!currentUser) return;

    const snapshot = await getDocs(userCollection("sales"));

    sales = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    const paymentList = document.getElementById("paymentList");
    const pendingDropdown = document.getElementById("pendingSale");

    if (paymentList) paymentList.innerHTML = "";

    if (pendingDropdown) {
        pendingDropdown.innerHTML =
            `<option value="">Select Pending Purchase</option>`;
    }

    sales.forEach(sale => {
        const amounts = getSaleAmounts(sale);

        if (paymentList) {
            paymentList.innerHTML += `
                <tr>
                    <td>${escapeHTML(sale.customerName)}</td>
                    <td>${escapeHTML(sale.mobile)}</td>
                    <td>${escapeHTML(sale.product)}</td>
                    <td>${escapeHTML(sale.quantity)}</td>
                    <td>${formatDate(sale.sellingDate)}</td>
                    <td>₹${money(amounts.original)}</td>
                    <td>₹${money(sale.discountAmount)}</td>
                    <td>₹${money(amounts.final)}</td>
                    <td>₹${money(amounts.paid)}</td>
                    <td>₹${money(amounts.pending)}</td>
                    <td>
                        <button onclick="editSale('${sale.id}')">Edit</button>
                        <button onclick="deleteSale('${sale.id}')">Delete</button>
                    </td>
                </tr>
            `;
        }

        if (pendingDropdown && amounts.pending > 0) {
            pendingDropdown.innerHTML += `
                <option value="${escapeHTML(sale.id)}">
                    ${escapeHTML(sale.customerName)} - ${escapeHTML(sale.product)}
                    (Pending ₹${money(amounts.pending)})
                </option>
            `;
        }
    });

    updateDashboard();
}


// ==========================================
// 17. EDIT PURCHASE
// ==========================================

window.editSale = async function (saleId) {
    const sale = sales.find(item => item.id === saleId);

    if (!sale) return;

    const oldQuantity = Number(sale.quantity || 0);

    const quantityText = prompt(
        "Enter updated quantity:",
        oldQuantity
    );

    if (quantityText === null) return;

    const discountText = prompt(
        "Enter updated discount amount:",
        Number(sale.discountAmount || 0)
    );

    if (discountText === null) return;

    const newDate = prompt(
        "Enter purchase date (YYYY-MM-DD):",
        sale.sellingDate || ""
    );

    if (newDate === null) return;

    const newQuantity = Number(quantityText);
    const newDiscount = Number(discountText);

    if (!Number.isFinite(newQuantity) || newQuantity <= 0 ||
        !Number.isFinite(newDiscount) || newDiscount < 0) {
        alert("Enter valid quantity and discount.");
        return;
    }

    const productId = sale.productId ||
        products.find(item => item.name === sale.product)?.id;

    if (!productId) {
        alert("Original product not found.");
        return;
    }

    const product = getProductById(productId);

    if (!product) {
        alert("Original product has been deleted.");
        return;
    }

    const newOriginal = newQuantity * Number(product.price);
    const newFinal = newOriginal - newDiscount;
    const oldAmounts = getSaleAmounts(sale);

    if (newDiscount > newOriginal) {
        alert("Discount cannot be greater than purchase amount.");
        return;
    }

    if (newFinal < oldAmounts.paid) {
        alert("Final amount cannot be less than the amount already paid.");
        return;
    }

    const newPending = newFinal - oldAmounts.paid;
    const amountDifference = newFinal - oldAmounts.final;
    const quantityDifference = oldQuantity - newQuantity;

    try {
        await runTransaction(db, async transaction => {
            const saleRef = userDocument("sales", saleId);
            const customerRef = userDocument("customers", sale.customerId);
            const productRef = userDocument("products", productId);

            const saleSnapshot = await transaction.get(saleRef);
            const customerSnapshot = await transaction.get(customerRef);
            const productSnapshot = await transaction.get(productRef);

            if (!saleSnapshot.exists() ||
                !customerSnapshot.exists() ||
                !productSnapshot.exists()) {
                throw new Error("Purchase, customer or product not found.");
            }

            const productData = productSnapshot.data();

            if (newQuantity > oldQuantity) {
                const extraNeeded = newQuantity - oldQuantity;

                if (Number(productData.quantity) < extraNeeded) {
                    throw new Error("Not enough stock for increased quantity.");
                }
            }

            transaction.update(productRef, {
                quantity:
                    Number(productData.quantity) + quantityDifference
            });

            const customerData = customerSnapshot.data();

            transaction.update(customerRef, {
                totalPurchase:
                    Number(customerData.totalPurchase || 0) + amountDifference,

                pendingBalance:
                    Number(customerData.pendingBalance || 0) +
                    (newPending - oldAmounts.pending)
            });

            transaction.update(saleRef, {
                productId,
                quantity: newQuantity,
                originalAmount: newOriginal,
                discountAmount: newDiscount,
                finalAmount: newFinal,
                pendingAmount: newPending,
                sellingDate: newDate
            });
        });

        const relatedPayments = await getDocs(
            query(
                userCollection("paymentRecords"),
                where("saleId", "==", saleId)
            )
        );

        if (!relatedPayments.empty) {
            const batch = writeBatch(db);

            relatedPayments.forEach(item => {
                batch.update(userDocument("paymentRecords", item.id), {
                    purchaseDate: newDate
                });
            });

            await batch.commit();
        }

        alert("Purchase updated successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error updating purchase: " + error.message);
    }
};


// ==========================================
// 18. DELETE PURCHASE
// ==========================================

window.deleteSale = async function (saleId) {
    const sale = sales.find(item => item.id === saleId);

    if (!sale) return;

    if (!confirm(
        `Delete this purchase?\n\nCustomer: ${sale.customerName}\nProduct: ${sale.product}\n\nStock will be restored and related payment records will be deleted.`
    )) {
        return;
    }

    try {
        const relatedPayments = await getDocs(
            query(
                userCollection("paymentRecords"),
                where("saleId", "==", saleId)
            )
        );

        await runTransaction(db, async transaction => {
            const saleRef = userDocument("sales", saleId);
            const customerRef = userDocument("customers", sale.customerId);

            const saleSnapshot = await transaction.get(saleRef);
            const customerSnapshot = await transaction.get(customerRef);

            if (!saleSnapshot.exists()) {
                throw new Error("Purchase not found.");
            }

            const saleData = saleSnapshot.data();
            const amounts = getSaleAmounts(saleData);

            const productId = saleData.productId ||
                products.find(item => item.name === saleData.product)?.id;

            let productRef = null;
            let productSnapshot = null;

            if (productId) {
                productRef = userDocument("products", productId);
                productSnapshot = await transaction.get(productRef);
            }

            const paymentItems = [];

            for (const item of relatedPayments.docs) {
                const paymentRef = userDocument("paymentRecords", item.id);
                const paymentSnapshot = await transaction.get(paymentRef);

                paymentItems.push({
                    ref: paymentRef,
                    snapshot: paymentSnapshot
                });
            }

            if (customerSnapshot.exists()) {
                const customerData = customerSnapshot.data();

                transaction.update(customerRef, {
                    totalPurchase: Math.max(
                        0,
                        Number(customerData.totalPurchase || 0) - amounts.final
                    ),

                    totalPaid: Math.max(
                        0,
                        Number(customerData.totalPaid || 0) - amounts.paid
                    ),

                    pendingBalance: Math.max(
                        0,
                        Number(customerData.pendingBalance || 0) - amounts.pending
                    )
                });
            }

            if (productSnapshot && productSnapshot.exists()) {
                transaction.update(productRef, {
                    quantity:
                        Number(productSnapshot.data().quantity || 0) +
                        Number(saleData.quantity || 0)
                });
            }

            transaction.delete(saleRef);

            paymentItems.forEach(item => {
                if (item.snapshot.exists()) {
                    transaction.delete(item.ref);
                }
            });
        });

        alert("Purchase deleted successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error deleting purchase: " + error.message);
    }
};


// ==========================================
// 19. RECEIVE LATER PAYMENT
// ==========================================

window.addLaterPayment = async function () {
    if (!currentUser) return;

    const saleId = document.getElementById("pendingSale").value;

    const amountText = document.getElementById("laterPaidAmount").value;
    const amount = Number(amountText);

    const paymentDate =
        document.getElementById("laterPaymentDate").value;

    if (!saleId || !paymentDate || amountText === "" ||
        !Number.isFinite(amount) || amount <= 0) {
        showMessage(
            "laterPaymentMessage",
            "Select purchase, enter payment amount and payment date."
        );
        return;
    }

    const paymentRef = doc(userCollection("paymentRecords"));

    try {
        await runTransaction(db, async transaction => {
            const saleRef = userDocument("sales", saleId);
            const saleSnapshot = await transaction.get(saleRef);

            if (!saleSnapshot.exists()) {
                throw new Error("Purchase not found.");
            }

            const saleData = saleSnapshot.data();

            const customerRef = userDocument(
                "customers",
                saleData.customerId
            );

            const customerSnapshot = await transaction.get(customerRef);

            if (!customerSnapshot.exists()) {
                throw new Error("Customer not found.");
            }

            const amounts = getSaleAmounts(saleData);

            if (amount > amounts.pending) {
                throw new Error("Payment cannot exceed pending balance.");
            }

            const newPaid = amounts.paid + amount;
            const newPending = amounts.pending - amount;

            transaction.update(saleRef, {
                paidAmount: newPaid,
                pendingAmount: newPending
            });

            const customerData = customerSnapshot.data();

            transaction.update(customerRef, {
                totalPaid:
                    Number(customerData.totalPaid || 0) + amount,

                pendingBalance:
                    Number(customerData.pendingBalance || 0) - amount
            });

            transaction.set(paymentRef, {
                saleId,
                customerId: saleData.customerId,
                customerName: saleData.customerName,
                product: saleData.product,
                purchaseDate: saleData.sellingDate,
                amount,
                paymentDate,
                createdAt: serverTimestamp()
            });
        });

        alert("Payment received successfully!");

        document.getElementById("laterPaidAmount").value = "";
        document.getElementById("laterPaymentDate").value = "";

        showMessage("laterPaymentMessage", "");

        await loadAllData();

    } catch (error) {
        showMessage("laterPaymentMessage", error.message);
    }
};


// ==========================================
// 20. LOAD PAYMENT HISTORY
// ==========================================

async function loadPaymentHistory() {
    if (!currentUser) return;

    const snapshot = await getDocs(userCollection("paymentRecords"));

    paymentRecords = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
    }));

    const historyList =
        document.getElementById("paymentHistoryList");

    if (!historyList) return;

    historyList.innerHTML = "";

    paymentRecords.forEach(payment => {
        historyList.innerHTML += `
            <tr>
                <td>${escapeHTML(payment.customerName)}</td>
                <td>${escapeHTML(payment.product)}</td>
                <td>${formatDate(payment.purchaseDate)}</td>
                <td>${formatDate(payment.paymentDate)}</td>
                <td>₹${money(payment.amount)}</td>
                <td>
                    <button onclick="editPaymentHistory('${payment.id}')">Edit</button>
                    <button onclick="deletePaymentHistory('${payment.id}')">Delete</button>
                </td>
            </tr>
        `;
    });
}


// ==========================================
// 21. EDIT PAYMENT HISTORY
// ==========================================

window.editPaymentHistory = async function (paymentId) {
    const payment = paymentRecords.find(item => item.id === paymentId);

    if (!payment) return;

    const amountText = prompt(
        "Enter updated payment amount:",
        payment.amount
    );

    if (amountText === null) return;

    const date = prompt(
        "Enter payment date (YYYY-MM-DD):",
        payment.paymentDate || ""
    );

    if (date === null) return;

    const newAmount = Number(amountText);

    if (!Number.isFinite(newAmount) || newAmount <= 0) {
        alert("Enter a valid payment amount.");
        return;
    }

    try {
        await runTransaction(db, async transaction => {
            const paymentRef = userDocument("paymentRecords", paymentId);
            const paymentSnapshot = await transaction.get(paymentRef);

            if (!paymentSnapshot.exists()) {
                throw new Error("Payment record not found.");
            }

            const paymentData = paymentSnapshot.data();

            const saleRef = userDocument("sales", paymentData.saleId);
            const customerRef = userDocument(
                "customers",
                paymentData.customerId
            );

            const saleSnapshot = await transaction.get(saleRef);
            const customerSnapshot = await transaction.get(customerRef);

            if (!saleSnapshot.exists() || !customerSnapshot.exists()) {
                throw new Error("Related purchase or customer not found.");
            }

            const saleData = saleSnapshot.data();
            const customerData = customerSnapshot.data();

            const difference =
                newAmount - Number(paymentData.amount || 0);

            const amounts = getSaleAmounts(saleData);

            const newPaid = amounts.paid + difference;
            const newPending = amounts.final - newPaid;

            if (newPaid < 0 || newPaid > amounts.final) {
                throw new Error(
                    "Updated payment would make the total paid invalid."
                );
            }

            transaction.update(saleRef, {
                paidAmount: newPaid,
                pendingAmount: newPending
            });

            transaction.update(customerRef, {
                totalPaid:
                    Number(customerData.totalPaid || 0) + difference,

                pendingBalance:
                    Number(customerData.pendingBalance || 0) - difference
            });

            transaction.update(paymentRef, {
                amount: newAmount,
                paymentDate: date
            });
        });

        alert("Payment history updated successfully!");
        await loadAllData();

    } catch (error) {
        alert("Error editing payment: " + error.message);
    }
};


// ==========================================
// 22. DELETE PAYMENT HISTORY
// ==========================================

window.deletePaymentHistory = async function (paymentId) {
    const payment = paymentRecords.find(item => item.id === paymentId);

    if (!payment) return;

    if (!confirm(
        `Delete this payment?\n\nCustomer: ${payment.customerName}\nAmount: ₹${money(payment.amount)}\n\nThis amount will be added back to pending balance.`
    )) {
        return;
    }

    try {
        await runTransaction(db, async transaction => {
            const paymentRef = userDocument("paymentRecords", paymentId);
            const paymentSnapshot = await transaction.get(paymentRef);

            if (!paymentSnapshot.exists()) {
                throw new Error("Payment record not found.");
            }

            const paymentData = paymentSnapshot.data();

            const saleRef = userDocument("sales", paymentData.saleId);
            const customerRef = userDocument(
                "customers",
                paymentData.customerId
            );

            const saleSnapshot = await transaction.get(saleRef);
            const customerSnapshot = await transaction.get(customerRef);

            if (!saleSnapshot.exists() || !customerSnapshot.exists()) {
                throw new Error("Related purchase or customer not found.");
            }

            const saleData = saleSnapshot.data();
            const customerData = customerSnapshot.data();

            const amount = Number(paymentData.amount || 0);
            const amounts = getSaleAmounts(saleData);

            const newPaid = amounts.paid - amount;
            const newPending = amounts.final - newPaid;

            if (newPaid < 0) {
                throw new Error("Payment record does not match purchase.");
            }

            transaction.update(saleRef, {
                paidAmount: newPaid,
                pendingAmount: newPending
            });

            transaction.update(customerRef, {
                totalPaid: Math.max(
                    0,
                    Number(customerData.totalPaid || 0) - amount
                ),

                pendingBalance:
                    Number(customerData.pendingBalance || 0) + amount
            });

            transaction.delete(paymentRef);
        });

        alert("Payment deleted. Pending balance updated.");
        await loadAllData();

    } catch (error) {
        alert("Error deleting payment: " + error.message);
    }
};


// ==========================================
// 23. UPDATE DASHBOARD
// ==========================================

function updateDashboard() {
    const totalProducts = products.length;

    const totalStock = products.reduce(
        (total, product) =>
            total + Number(product.quantity || 0),
        0
    );

    const totalSales = sales.reduce(
        (total, sale) =>
            total + getSaleAmounts(sale).final,
        0
    );

    const totalPending = sales.reduce(
        (total, sale) =>
            total + getSaleAmounts(sale).pending,
        0
    );

    const productsElement = document.getElementById("totalProducts");
    const stockElement = document.getElementById("totalStock");
    const salesElement = document.getElementById("totalSales");
    const pendingElement = document.getElementById("totalPending");

    if (productsElement) {
        productsElement.textContent = totalProducts;
    }

    if (stockElement) {
        stockElement.textContent = totalStock;
    }

    if (salesElement) {
        salesElement.textContent = `₹${money(totalSales)}`;
    }

    if (pendingElement) {
        pendingElement.textContent = `₹${money(totalPending)}`;
    }
}


// ==========================================
// 24. LOAD ALL DATA
// ==========================================

async function loadAllData() {
    if (!currentUser) return;

    try {
        await loadProducts();
        await loadCustomers();
        await loadPayments();
        await loadPaymentHistory();

        updateDashboard();

    } catch (error) {
        console.error("Error loading shop data:", error);
        alert("Unable to load shop data: " + error.message);
    }
}


// ==========================================
// 25. AUTHENTICATION STATE
// ==========================================

onAuthStateChanged(auth, async user => {
    currentUser = user;

    const loginSection = document.getElementById("loginSection");
    const registerSection = document.getElementById("registerSection");
    const shopSection = document.getElementById("shopSection");

    if (user) {
        if (loginSection) loginSection.style.display = "none";
        if (registerSection) registerSection.style.display = "none";
        if (shopSection) shopSection.style.display = "block";

        try {
            const profileSnapshot = await getDoc(
                doc(db, "users", user.uid)
            );

            const welcomeUser = document.getElementById("welcomeUser");

            if (welcomeUser) {
                if (profileSnapshot.exists()) {
                    const profile = profileSnapshot.data();

                    welcomeUser.textContent =
                        "Welcome, " + (profile.username || user.email);
                } else {
                    welcomeUser.textContent = "Welcome, " + user.email;
                }
            }

            await loadAllData();

        } catch (error) {
            console.error("Account loading error:", error);
            alert("Unable to load account: " + error.message);
        }

    } else {
        if (loginSection) loginSection.style.display = "block";
        if (registerSection) registerSection.style.display = "none";
        if (shopSection) shopSection.style.display = "none";

        products = [];
        customers = [];
        sales = [];
        paymentRecords = [];

        currentSale = {
            productId: "",
            product: "",
            quantity: 0,
            originalAmount: 0,
            sellingDate: ""
        };
    }
});