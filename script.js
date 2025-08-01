// --- Firebase Configuration for Local Development ---
// IMPORTANT: For actual data persistence (saving alerts and history)
// and full Firebase functionality, you MUST replace the placeholder values
// below with your real Firebase project details.
// 1. Go to Firebase Console: https://console.firebase.google.com/
// 2. Create a new project or select an existing one.
// 3. Add a Web App to your project (</> icon).
// 4. Copy the Firebase SDK config object it provides.
// 5. Paste your values into the fields below.
const __app_id = 'phishsense-local-app'; // You can use any string for local testing
const __firebase_config = JSON.stringify({
    apiKey: "AIzaSyAr9TUOuBDG8CeE7_D_e8_45t-e75hetXo",
    authDomain: "phishing-links-scanner.firebaseapp.com",
    projectId: "phishing-links-scanner",
    storageBucket: "phishing-links-scanner.firebasestorage.app",
    messagingSenderId: "121994710243",
    appId: "1:121994710243:web:01cf383fd4a4ae434f49d6",
    measurementId: "G-36YHRBNGEH"
});
// --- End Firebase Configuration ---

// Firebase Imports
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, collection, addDoc, query, where, getDocs, limit } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Global Firebase variables
let app;
let db;
let auth;
let userId;
let appIdFromGlobal = __app_id; // Use the locally defined __app_id
let lastCheckedUrl = '';

// Get references to DOM elements
const urlInput = document.getElementById('urlInput');
const checkButton = document.getElementById('checkButton');
const loadingIndicator = document.getElementById('loadingIndicator');
const resultBox = document.getElementById('resultBox');

const emailContentInput = document.getElementById('emailContentInput');
const emailRewriteOutput = document.getElementById('emailRewriteOutput');
const emailRewriteLoading = document.getElementById('emailRewriteLoading');
const rewriteEmailButton = document.getElementById('rewriteEmailButton');

const aiUrlInput = document.getElementById('aiUrlInput');
const aiLookupButton = document.getElementById('aiLookupButton');
const aiLoadingIndicator = document.getElementById('aiLoadingIndicator');
const aiLookupOutput = document.getElementById('aiLookupOutput');

const alertsList = document.getElementById('alertsList');
const fetchAlertsButton = document.getElementById('fetchAlertsButton');

const scanHistoryList = document.getElementById('scanHistoryList');
const fetchScanHistoryButton = document.getElementById('fetchScanHistoryButton');

// Theme toggle elements
const themeToggleButton = document.getElementById('themeToggleButton');
const htmlElement = document.documentElement;

// Function to set theme
function setTheme(theme) {
    htmlElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    // Update button text based on the *next* theme
    if (theme === 'dark') {
        themeToggleButton.textContent = 'Switch to Light Mode';
    } else {
        themeToggleButton.textContent = 'Switch to Dark Mode';
    }
}

// Apply saved theme on load
const savedTheme = localStorage.getItem('theme') || 'dark'; // Default to dark if no theme saved
setTheme(savedTheme);

// Event listener for theme toggle button
themeToggleButton.addEventListener('click', () => {
    const currentTheme = htmlElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
});


// Initialize Firebase on window load
window.onload = async function() {
    console.log('Window loaded, initializing Firebase...');
    console.log('Buttons found:', {
        fetchAlertsButton: !!fetchAlertsButton,
        fetchScanHistoryButton: !!fetchScanHistoryButton
    });
    try {
        const firebaseConfig = JSON.parse(__firebase_config);
        const userIdDisplayElement = document.getElementById('userIdDisplay');

        // Check if Firebase API key is valid (not empty or placeholder)
        if (!firebaseConfig.apiKey || firebaseConfig.apiKey === "YOUR_FIREBASE_API_KEY" || firebaseConfig.apiKey === "") {
            console.warn("Firebase API key is missing or is a placeholder. Firebase features (alerts, history) will not function.");
            userIdDisplayElement.textContent = 'Firebase: Offline Mode'; // Clearer message
            db = null; // Set db to null to prevent attempts to use it
            auth = null; // Set auth to null
            // Generate a temporary user ID for UI display, as no real auth will occur
            userId = crypto.randomUUID();
            userIdDisplayElement.textContent = `User ID: ${userId.substring(0, 8)}... (Offline)`;
            
            // Enable buttons with offline functionality
            fetchAlertsButton.disabled = false;
            fetchScanHistoryButton.disabled = false;
            console.log('Buttons enabled for offline mode');
            
            return; // Exit the onload function early
        }

        // If API key is valid, proceed with Firebase initialization
        app = initializeApp(firebaseConfig);
        db = getFirestore(app);
        auth = getAuth(app);

        // Attempt to sign in with custom token if available, otherwise anonymously
        // __initial_auth_token is typically provided by the Canvas environment.
        // For local VS Code, it will be undefined, so signInAnonymously will be used.
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token !== "") {
            await signInWithCustomToken(auth, __initial_auth_token);
        } else {
            await signInAnonymously(auth);
        }

        onAuthStateChanged(auth, (user) => {
            if (user) {
                userId = user.uid;
                // Display truncated User ID for brevity, full ID is in console
                userIdDisplayElement.textContent = `User ID: ${userId.substring(0, 8)}...`;
                console.log("Firebase initialized and user signed in:", userId);
                // Enable buttons if they were disabled (only relevant if Firebase was initially offline)
                fetchAlertsButton.disabled = false;
                fetchScanHistoryButton.disabled = false;
                fetchAlerts();
                fetchAnalysisLogs();
            } else {
                console.log("User is signed out or not authenticated.");
                userIdDisplayElement.textContent = 'Not signed in.';
                alertsList.innerHTML = '<p class="no-alerts">Please sign in to view your alerts.</p>';
                scanHistoryList.innerHTML = '<p class="no-history">Please sign in to view your scan history.</p>';
            }
        });

    } catch (error) {
        console.error("Error initializing Firebase:", error);
        document.getElementById('userIdDisplay').textContent = `Firebase Error - Running in Demo Mode`;
        // Enable buttons with offline functionality even if Firebase fails
        fetchAlertsButton.disabled = false;
        fetchScanHistoryButton.disabled = false;
        console.log('Buttons enabled after Firebase error');
        // Set offline mode variables
        db = null;
        auth = null;
        userId = crypto.randomUUID();
    }
};


// Function to simulate AI check with detailed analysis and explainability
async function checkUrlWithAI(url) {
    lastCheckedUrl = url;
    return new Promise(resolve => {
        setTimeout(async () => {
            let isPhishing = false;
            let riskPercentage = 5;
            let secureKeywords = [];
            let unsecureKeywords = [];
            let analysisSummary = '';
            let explanationPoints = [];
            let linkInfo = { protocol: 'N/A', domain: 'N/A' };
            let domainAge = 'unknown';

            const lowerCaseUrl = url.toLowerCase();

            // --- Simulate Keyword Detection ---
            const unsecureTerms = [
                'phish', 'scam', 'malicious', 'login', 'verify', 'update', 'account', 'bank', 'paypal',
                'urgent', 'free-money', 'prize', 'giveaway', 'clickhere', 'bit.ly', 'tinyurl.com',
                'security-alert', 'password-reset', 'invoice', 'payment-failed', 'suspicious-activity'
            ];
            const secureTerms = [
                'google.com', 'microsoft.com', 'apple.com', 'amazon.com', 'wikipedia.org', 'https://',
                'official', 'support', 'trusted'
            ];

            unsecureTerms.forEach(term => {
                if (lowerCaseUrl.includes(term)) {
                    unsecureKeywords.push(term);
                    riskPercentage += Math.floor(Math.random() * 15) + 8; // Add 8-22% for each unsecure term
                    explanationPoints.push(`Contains suspicious keyword: '${term}'`);
                }
            });

            secureTerms.forEach(term => {
                if (lowerCaseUrl.includes(term)) {
                    secureKeywords.push(term);
                    riskPercentage -= Math.floor(Math.random() * 7) + 3; // Subtract 3-9% for each secure term
                    explanationPoints.push(`Contains secure indicator: '${term}'`);
                }
            });

            // --- Simulate Advanced Checks ---

            // 1. HTTPS Check
            if (!lowerCaseUrl.startsWith('https://')) {
                riskPercentage += 25; // Significant penalty for non-HTTPS
                unsecureKeywords.push('http:// (non-HTTPS)');
                explanationPoints.push('Uses insecure HTTP protocol instead of HTTPS.');
            } else {
                secureKeywords.push('HTTPS (secure connection)');
            }

            // 2. Suspicious TLDs (Top-Level Domains)
            const suspiciousTlds = ['.xyz', '.top', '.loan', '.bid', '.win', '.zip', '.mov', '.gq', '.cf', '.tk', '.ml'];
            const domainMatch = url.match(/\.([a-z]{2,})$/i);
            if (domainMatch && suspiciousTlds.includes(domainMatch[0].toLowerCase())) {
                riskPercentage += 30;
                unsecureKeywords.push(`suspicious TLD: ${domainMatch[0]}`);
                explanationPoints.push(`Uses a Top-Level Domain (TLD) commonly associated with malicious activity: '${domainMatch[0]}'`);
            }

            // 3. Domain Age Simulation (Random for demo)
            const isNewlyRegistered = Math.random() < 0.3; // 30% chance of being newly registered
            if (isNewlyRegistered) {
                riskPercentage += 20;
                domainAge = 'newly registered';
                explanationPoints.push('The domain appears to be newly registered, a common tactic for phishing sites.');
            } else {
                domainAge = 'established';
            }

            // 4. Mismatched Text (Simulated)
            // This is a very basic simulation. A real system would parse HTML/email content.
            if (lowerCaseUrl.includes('apple') && (lowerCaseUrl.includes('login') || lowerCaseUrl.includes('id')) && !lowerCaseUrl.includes('apple.com')) {
                riskPercentage += 40;
                explanationPoints.push("Potential brand impersonation: URL mentions 'apple' but is not from 'apple.com'.");
                unsecureKeywords.push('brand impersonation');
            }
            if (lowerCaseUrl.includes('bank') && (lowerCaseUrl.includes('update') || lowerCaseUrl.includes('verify')) && !lowerCaseUrl.match(/bank\.[a-z]{2,}/)) {
                riskPercentage += 45;
                explanationPoints.push("Potential financial institution impersonation: URL mentions 'bank' but not a known banking domain.");
                unsecureKeywords.push('financial impersonation');
            }

            // 5. Redirection Chain (Simulated)
            const hasRedirects = Math.random() < 0.2; // 20% chance of having redirects
            if (hasRedirects) {
                riskPercentage += 15;
                explanationPoints.push('The URL might involve multiple redirects, a technique used to obscure the final malicious destination.');
                unsecureKeywords.push('multiple redirects');
            }


            // Cap risk percentage between 0 and 100
            riskPercentage = Math.max(0, Math.min(100, riskPercentage));

            // Determine if phishing based on threshold
            if (riskPercentage > 55) { // Adjusted threshold
                isPhishing = true;
            }

            // --- Generate Analysis Summary ---
            if (url.trim() === '') {
                analysisSummary = 'No URL provided for analysis.';
                isPhishing = false;
                riskPercentage = 0;
            } else if (isPhishing) {
                if (riskPercentage > 85) {
                    analysisSummary = '<strong>Very High Risk:</strong> This URL exhibits strong characteristics of a phishing or malicious link. Exercise extreme caution and do NOT click.';
                } else if (riskPercentage > 70) {
                    analysisSummary = '<strong>High Risk:</strong> This URL is highly suspicious and likely a phishing attempt. Avoid clicking or entering any information.';
                } else {
                    analysisSummary = '<strong>Moderate to High Risk:</strong> This URL shows several suspicious indicators. It is advisable to avoid it.';
                }
            } else {
                if (riskPercentage < 15) {
                    analysisSummary = '<strong>Low Risk:</strong> This URL appears to be safe based on our current analysis. However, always remain vigilant.';
                } else {
                    analysisSummary = '<strong>Low to Moderate Risk:</strong> This URL shows some minor suspicious indicators, but generally appears safe. Proceed with caution.';
                }
            }

            // --- Extract Link Info ---
            try {
                const urlObj = new URL(url);
                linkInfo.protocol = urlObj.protocol;
                linkInfo.domain = urlObj.hostname;
                linkInfo.path = urlObj.pathname;
                linkInfo.queryParams = urlObj.search;
            } catch (e) {
                // Invalid URL, keep N/A
                explanationPoints.push('The provided URL format is invalid.');
            }

            // Save to Firestore logs ONLY IF Firebase is initialized and user is authenticated
            if (db && userId && url.trim() !== '' && auth && auth.currentUser) { // Added auth check
                try {
                    await addDoc(collection(db, `artifacts/${appIdFromGlobal}/users/${userId}/urlAnalysisLogs`), {
                        url: url,
                        isPhishing: isPhishing,
                        riskPercentage: riskPercentage,
                        timestamp: new Date().toISOString()
                    });
                    console.log("URL analysis logged successfully:", url);
                    fetchAnalysisLogs(); // Refresh logs after saving

                    // NEW: Add an alert if phishing is detected
                    if (isPhishing) {
                        await addDoc(collection(db, `artifacts/${appIdFromGlobal}/users/${userId}/alerts`), {
                            type: 'warning', // Use 'warning' for detected phishing
                            message: `🚨 Phishing URL Detected: "${url}" (Risk: ${riskPercentage}%). Do NOT click!`,
                            timestamp: new Date().toISOString(),
                            url: url, // Store the URL in the alert for context
                            riskPercentage: riskPercentage
                        });
                        console.log("Phishing detection alert added:", url);
                        fetchAlerts(); // Refresh alerts after adding
                    }

                } catch (logError) {
                    console.error("Error logging URL analysis or adding alert to Firestore:", logError);
                }
            } else {
                console.warn("Firebase not fully configured or user not authenticated. Data will not be saved.");
            }

            resolve({
                isPhishing,
                message: isPhishing ? 'PHISHING ATTEMPT DETECTED!' : 'URL APPEARS SAFE',
                riskPercentage,
                secureKeywords,
                unsecureKeywords,
                analysisSummary,
                explanationPoints, // New field for explainability
                linkInfo,
                domainAge // New field
            });
        }, 2000); // Simulate 2 seconds of processing
    });
}

// Function to call LLM for URL insight
async function lookupUrlWithAI(url) {
    aiLookupOutput.innerHTML = ''; // Clear previous output
    aiLookupOutput.classList.add('loading');
    aiLookupOutput.textContent = 'Getting AI Insight...';
    aiLookupButton.disabled = true;
    aiLoadingIndicator.style.display = 'block';

    try {
        const prompt = `Provide a concise security analysis and general information about the following URL in a bulleted list format. Each point should be a key insight. Include:
- The URL's likely purpose.
- Any potential security concerns (e.g., phishing indicators, insecure protocols, suspicious domain characteristics).
- General details about the domain (e.g., its apparent legitimacy, common associations).
- If it's a known malicious pattern, explain why in a specific point.
- If it's safe, explain why in a specific point.
Be brief and to the point for each bullet.
URL: ${url}`;

        let chatHistory = [];
        chatHistory.push({ role: "user", parts: [{ text: prompt }] });
        const payload = { contents: chatHistory };

        // IMPORTANT: For local VS Code execution, you need to provide your Gemini API Key here.
        // 1. Go to Google AI Studio: https://aistudio.google.com/app/apikey
        // 2. Create an API Key.
        // 3. Replace "YOUR_GEMINI_API_KEY" below with your actual key.
        const apiKey = "AIzaSyDkcw1N94Ja37Q3WEyXLJoIAvuV_ToJCzQ"; // <--- REPLACED WITH YOUR ACTUAL GEMINI API KEY

        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            // Improved error message for API issues
            const errorData = await response.json();
            throw new Error(`API error: ${response.status} ${errorData.error?.message || 'Something went wrong'}`);
        }

        const result = await response.json();

        if (result.candidates && result.candidates.length > 0 &&
            result.candidates[0].content && result.candidates[0].content.parts &&
            result.candidates[0].content.parts.length > 0) {
            const text = result.candidates[0].content.parts[0].text;
            // Set innerHTML to render Markdown (e.g., bullet points)
            aiLookupOutput.innerHTML = text;
        } else {
            aiLookupOutput.innerHTML = 'Could not get AI insight for this URL. Please try again.';
        }
    } catch (error) {
        console.error('Error fetching AI insight:', error);
        aiLookupOutput.innerHTML = `Error: Failed to get AI insight. ${error.message}`;
    } finally {
        aiLookupOutput.classList.remove('loading');
        aiLookupButton.disabled = false;
        aiLoadingIndicator.style.display = 'none';
    }
}


// Event listener for the Check URL button (Phishing Analysis)
checkButton.addEventListener('click', async () => {
    const url = urlInput.value.trim();

    // Clear previous results and reset styling
    resultBox.innerHTML = '<p>Enter a URL above to get a detailed security analysis.</p>'; // Reset to default message
    resultBox.classList.remove('safe', 'phishing');
    resultBox.style.display = 'flex'; // Ensure it's visible

    if (url === '') {
        loadingIndicator.style.display = 'block';
        loadingIndicator.textContent = 'Please enter a URL to check.';
        setTimeout(() => {
            loadingIndicator.style.display = 'none';
            loadingIndicator.textContent = 'Analyzing URL...'; // Reset text
        }, 2000);
        return;
    }

    // Show loading indicator
    loadingIndicator.style.display = 'block';
    checkButton.disabled = true; // Disable button during check

    try {
        const result = await checkUrlWithAI(url);

        // Hide loading indicator
        loadingIndicator.style.display = 'none';
        checkButton.disabled = false; // Re-enable button

        // Determine result box class
        if (result.isPhishing) {
            resultBox.classList.add('phishing');
        } else {
            resultBox.classList.add('safe');
        }

        // Determine progress bar color class
        let progressBarColorClass = '';
        if (result.riskPercentage <= 30) {
            progressBarColorClass = 'low-risk';
        } else if (result.riskPercentage <= 70) {
            progressBarColorClass = 'medium-risk';
        } else {
            progressBarColorClass = 'high-risk';
        }


        // Construct result HTML with progress bar
        resultBox.innerHTML = `
            <p class="result-label">Status: ${result.message}</p>
            <p class="text-sm">URL: ${url}</p>
            <button class="copy-button" onclick="copyToClipboard(this, '${url}')">
                Copy URL
                <span class="copy-message">Copied!</span>
            </button>

            <div class="analysis-details">
                <h3>Detailed Analysis</h3>
                <p><strong>Risk Percentage:</strong></p>
                <div class="progress-bar-container">
                    <div class="progress-bar ${progressBarColorClass}" style="width: ${result.riskPercentage}%">
                        ${result.riskPercentage}%
                    </div>
                </div>
                <p class="mt-4"><strong>Analysis Summary:</strong> ${result.analysisSummary}</p>
                <p><strong>Explanation:</strong></p>
                <ul class="list-disc list-inside ml-4 text-sm">
                    ${result.explanationPoints.length > 0 ? result.explanationPoints.map(point => `<li>${point}</li>`).join('') : '<li>No specific indicators found.</li>'}
                </ul>
                <p class="mt-4"><strong>Link Information:</strong></p>
                <ul class="list-disc list-inside ml-4 text-sm">
                    <li><strong>Protocol:</strong> ${result.linkInfo.protocol}</li>
                    <li><strong>Domain:</strong> ${result.linkInfo.domain}</li>
                    <li><strong>Path:</strong> ${result.linkInfo.path || 'N/A'}</li>
                    <li><strong>Query Params:</strong> ${result.linkInfo.queryParams || 'N/A'}</li>
                    <li><strong>Domain Age:</strong> ${result.domainAge}</li>
                </ul>

                ${result.secureKeywords.length > 0 ? `
                    <p class="mt-4"><strong>Secure Keywords Identified:</strong></p>
                    <div class="keywords-list">
                        ${result.secureKeywords.map(k => `<span class="keyword-tag secure">${k}</span>`).join('')}
                    </div>
                ` : ''}
                ${result.unsecureKeywords.length > 0 ? `
                    <p class="mt-4"><strong>Unsecure Keywords Identified:</strong></p>
                    <div class="keywords-list">
                        ${result.unsecureKeywords.map(k => `<span class="keyword-tag unsecure">${k}</span>`).join('')}
                    </div>
                ` : ''}
            </div>
        `;

    } catch (error) {
        // Hide loading indicator
        loadingIndicator.style.display = 'none';
        checkButton.disabled = false; // Re-enable button

        resultBox.classList.add('phishing'); // Assume error means it's not safe to trust
        resultBox.innerHTML = `
            <p class="result-label">Error: Could not process the URL.</p>
            <p class="text-sm">Please try again later or check your internet connection.</p>
        `;
        console.error('Error checking URL:', error);
    }
});

// Event listener for the Get AI Insight button
aiLookupButton.addEventListener('click', async () => {
    const url = aiUrlInput.value.trim();
    if (url === '') {
        aiLookupOutput.innerHTML = 'Please enter a URL for AI insight.'; // Use innerHTML for consistency
        return;
    }
    await lookupUrlWithAI(url);
});


// Function to copy URL to clipboard with visual feedback
function copyToClipboard(buttonElement, text) {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    try {
        document.execCommand('copy');
        buttonElement.classList.add('copied');
        setTimeout(() => {
            buttonElement.classList.remove('copied');
        }, 1500); // Message disappears after 1.5 seconds
    } catch (err) {
        console.error('Failed to copy text: ', err);
        // Fallback for failed copy (can be a custom modal too)
        const fallbackMessage = document.createElement('span');
        fallbackMessage.textContent = 'Failed to copy!';
        fallbackMessage.style.cssText = 'position: absolute; bottom: -35px; left: 50%; transform: translateX(-50%); background-color: rgba(255, 0, 0, 0.7); color: white; padding: 6px 10px; border-radius: 6px; font-size: 0.8rem; opacity: 1; transition: opacity 0.3s ease-in-out; white-space: nowrap; z-index: 10;';
        buttonElement.appendChild(fallbackMessage);
        setTimeout(() => {
            fallbackMessage.remove();
        }, 2000);
    }
    document.body.removeChild(textarea);
}
window.copyToClipboard = copyToClipboard; // Make it globally accessible for onclick


// --- Firebase-enabled Reporting and Alerts ---

// Function to fetch and display user-specific alerts from Firestore
async function fetchAlerts() {
    // Check if Firebase is available
    if (!db || !auth) {
        // Offline mode - show demo alerts
        alertsList.innerHTML = `
            <div class="alert-item info">
                <span class="alert-icon">ℹ️</span>
                <div class="alert-content">
                    <p>Demo Mode: Firebase is not configured. This is a sample alert.</p>
                    <p class="alert-time">${new Date().toLocaleString()}</p>
                </div>
            </div>
            <div class="alert-item phishing">
                <span class="alert-icon">🚨</span>
                <div class="alert-content">
                    <p>Sample Alert: Phishing URL detected in your recent scans.</p>
                    <p class="text-xs text-gray-500 break-all mt-1">Link: https://fake-bank-login.suspicious-site.com</p>
                    <p class="alert-time">${new Date(Date.now() - 3600000).toLocaleString()}</p>
                </div>
            </div>
        `;
        return;
    }
    
    // Only attempt to fetch if Firebase is initialized and user is authenticated
    if (!userId || !auth.currentUser) { // Added auth check
        alertsList.innerHTML = '<p class="no-alerts">Please sign in to view your alerts.</p>';
        return;
    }

    alertsList.innerHTML = '<p class="no-alerts">Loading alerts...</p>'; // Loading state
    try {
        // Query the user's private alerts collection
        // Note: orderBy is commented out to avoid potential index issues in Canvas environment
        const alertsQuery = query(
            collection(db, `artifacts/${appIdFromGlobal}/users/${userId}/alerts`),
            // orderBy('timestamp', 'desc'), // Requires index, might cause errors in Canvas without manual setup
            limit(10) // Limit to last 10 alerts for brevity
        );
        const querySnapshot = await getDocs(alertsQuery);

        if (querySnapshot.empty) {
            alertsList.innerHTML = '<p class="no-alerts">No alerts found.</p>';
        } else {
            alertsList.innerHTML = ''; // Clear previous alerts
            const sortedAlerts = [];
            querySnapshot.forEach(doc => sortedAlerts.push(doc.data()));
            // Manually sort by timestamp if orderBy is not used in query
            sortedAlerts.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));


            sortedAlerts.forEach(alertData => {
                let alertTypeClass = '';
                let alertIcon = '💬'; // Default icon
                if (alertData.type === 'info') {
                    alertTypeClass = 'info';
                    alertIcon = 'ℹ️';
                } else if (alertData.type === 'warning') { // New warning type
                    alertTypeClass = 'phishing'; // Reusing phishing class for visual warning
                    alertIcon = '🚨';
                }
                const alertTime = new Date(alertData.timestamp).toLocaleString();
                const alertUrl = alertData.url ? `<p class="text-xs text-gray-500 break-all mt-1">Link: ${alertData.url}</p>` : ''; // Display URL if available

                alertsList.innerHTML += `
                            <div class="alert-item ${alertTypeClass}">
                                <span class="alert-icon">${alertIcon}</span>
                                <div class="alert-content">
                                    <p>${alertData.message}</p>
                                    ${alertUrl}
                                    <p class="alert-time">${alertTime}</p>
                                </div>
                            </div>
                        `;
            });
        }
    } catch (error) {
        alertsList.innerHTML = `<p class="no-alerts">Error fetching alerts: ${error.message}</p>`;
        console.error("Error fetching alerts:", error);
    }
}

fetchAlertsButton.addEventListener('click', () => {
    console.log('Fetch Alerts button clicked');
    fetchAlerts();
});


// Function to fetch and display URL analysis logs from Firestore
async function fetchAnalysisLogs() {
    // Check if Firebase is available
    if (!db || !auth) {
        // Offline mode - show demo scan history
        scanHistoryList.innerHTML = `
            <div class="history-item safe-entry">
                <span class="history-icon">✅</span>
                <div class="history-content">
                    <p><strong>Status:</strong> Safe</p>
                    <p><strong>URL:</strong> https://www.google.com</p>
                    <p class="history-time">${new Date(Date.now() - 1800000).toLocaleString()}</p>
                </div>
            </div>
            <div class="history-item phishing-entry">
                <span class="history-icon">⚠️</span>
                <div class="history-content">
                    <p><strong>Status:</strong> Phishing</p>
                    <p><strong>URL:</strong> https://fake-bank-login.suspicious-site.com</p>
                    <p class="history-time">${new Date(Date.now() - 3600000).toLocaleString()}</p>
                </div>
            </div>
            <div class="history-item safe-entry">
                <span class="history-icon">✅</span>
                <div class="history-content">
                    <p><strong>Status:</strong> Safe</p>
                    <p><strong>URL:</strong> https://github.com</p>
                    <p class="history-time">${new Date(Date.now() - 7200000).toLocaleString()}</p>
                </div>
            </div>
        `;
        return;
    }
    
    // Only attempt to fetch if Firebase is initialized and user is authenticated
    if (!userId || !auth.currentUser) { // Added auth check
        scanHistoryList.innerHTML = '<p class="no-history">Please sign in to view your scan history.</p>';
        return;
    }

    scanHistoryList.innerHTML = '<p class="no-history">Loading scan history...</p>'; // Loading state
    try {
        const logsQuery = query(
            collection(db, `artifacts/${appIdFromGlobal}/users/${userId}/urlAnalysisLogs`),
            // orderBy('timestamp', 'desc'), // Requires index, might cause errors in Canvas without manual setup
            limit(10) // Limit to last 10 logs for brevity
        );
        const querySnapshot = await getDocs(logsQuery);

        if (querySnapshot.empty) {
            scanHistoryList.innerHTML = '<p class="no-history">No scan history found. Analyze a URL to add to history.</p>';
        } else {
            scanHistoryList.innerHTML = ''; // Clear previous logs
            // Manually sort if orderBy is commented out
            const sortedLogs = [];
            querySnapshot.forEach(doc => sortedLogs.push(doc.data()));
            sortedLogs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));


            sortedLogs.forEach(logData => {
                const logTypeClass = logData.isPhishing ? 'phishing-entry' : 'safe-entry';
                const logIcon = logData.isPhishing ? '⚠️' : '✅';
                const logStatus = logData.isPhishing ? 'Phishing' : 'Safe';
                const logTime = new Date(logData.timestamp).toLocaleString();

                scanHistoryList.innerHTML += `
                            <div class="history-item ${logTypeClass}">
                                <span class="history-icon">${logIcon}</span>
                                <div class="history-content">
                                    <p><strong>Status:</strong> ${logStatus}</p>
                                    <p><strong>URL:</strong> ${logData.url}</p>
                                    <p class="history-time">${logTime}</p>
                                </div>
                            </div>
                        `;
            });
        }
    } catch (error) {
        scanHistoryList.innerHTML = `<p class="no-history">Error fetching scan history: ${error.message}</p>`;
        console.error("Error fetching analysis logs:", error);
    }
}

// Event listener for fetching scan history
fetchScanHistoryButton.addEventListener('click', () => {
    console.log('Fetch Scan History button clicked');
    fetchAnalysisLogs();
});


// Function to report an extracted link from the email rewriter
async function reportExtractedLink(linkToReport) {
    // Only report if Firebase is initialized and user is authenticated
    if (!db || !userId || !auth || !auth.currentUser) { // Added auth check
        emailRewriteOutput.textContent = 'Error: Firebase not initialized or user not logged in to report.';
        emailRewriteOutput.classList.remove('hidden');
        return;
    }

    try {
        // Store in a public collection for community reporting
        await addDoc(collection(db, `artifacts/${appIdFromGlobal}/public/data/phishingReports`), {
            url: linkToReport,
            reportedBy: userId,
            timestamp: new Date().toISOString(),
            source: 'email_rewriter_report',
            status: 'reported_by_user'
        });
        emailRewriteOutput.textContent += `\n\nLink "${linkToReport}" reported successfully! Thank you.`;
        console.log("Link reported from email rewriter:", linkToReport);

        // Add a private alert for the user that they reported a link
        await addDoc(collection(db, `artifacts/${appIdFromGlobal}/users/${userId}/alerts`), {
            type: 'info', // Keep as 'info'
            message: `✅ You reported a suspicious link from email content: "${linkToReport}".`,
            timestamp: new Date().toISOString(),
            url: linkToReport // Add URL for context
        });
        fetchAlerts(); // Refresh alerts
    } catch (error) {
        emailRewriteOutput.textContent += `\n\nError reporting link: ${error.message}`;
        console.error("Error reporting extracted link:", error);
    }
}


// Function to rewrite email using LLM
async function rewriteEmailWithAI() {
    const emailContent = emailContentInput.value.trim();

    emailRewriteOutput.classList.add('hidden'); // Hide previous output
    emailRewriteOutput.innerHTML = ''; // Clear previous content
    emailRewriteLoading.style.display = 'block'; // Show loading indicator
    rewriteEmailButton.disabled = true; // Disable button

    if (emailContent === '') {
        emailRewriteOutput.textContent = 'Please paste some email content to analyze.';
        emailRewriteOutput.classList.remove('hidden');
        emailRewriteLoading.style.display = 'none';
        rewriteEmailButton.disabled = false;
        return;
    }

    // Regex to find URLs in the pasted content
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    const foundUrls = emailContent.match(urlRegex);
    const firstFoundUrl = foundUrls ? foundUrls[0] : null;


    try {
        const prompt = `Analyze the following content, paying close attention to any embedded links.
        If the content or any link appears suspicious (e.g., phishing attempt, malware, unexpected redirects), suggest a **safe, concise reply** that avoids direct interaction and advises caution (e.g., "I cannot process this request. Please contact me via official channels.").
        If the content and any links appear safe and legitimate, provide a **brief, neutral summary** of the content's intent.
        Provide only the suggested reply or summary.

        Content:
        "${emailContent}"
        `;

        let chatHistory = [];
        chatHistory.push({ role: "user", parts: [{ text: prompt }] });
        const payload = { contents: chatHistory };
        const apiKey = "AIzaSyDkcw1N94Ja37Q3WEyXLJoIAvuV_ToJCzQ"; // <--- REPLACED WITH YOUR ACTUAL GEMINI API KEY
        const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-preview-05-20:generateContent?key=${apiKey}`;

        const response = await fetch(apiUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!response.ok) {
            // Improved error message for API issues
            const errorData = await response.json();
            throw new Error(`API error: ${response.status} ${errorData.error?.message || 'Something went wrong'}`);
        }

        const result = await response.json();

        if (result.candidates && result.candidates.length > 0 &&
            result.candidates[0].content && result.candidates[0].content.parts &&
            result.candidates[0].content.parts.length > 0) {
            const text = result.candidates[0].content.parts[0].text;
            emailRewriteOutput.textContent = text;
            emailRewriteOutput.classList.remove('hidden');

            // If a URL was found in the input, add a report button
            if (firstFoundUrl) {
                const reportButton = document.createElement('button');
                reportButton.textContent = 'Report this Link';
                reportButton.className = 'check-button mt-4'; // Reuse existing button style
                reportButton.style.fontSize = '0.9rem'; // Make it slightly smaller
                reportButton.style.padding = '8px 15px';
                reportButton.onclick = () => reportExtractedLink(firstFoundUrl);
                emailRewriteOutput.appendChild(reportButton);
            }

        } else {
            emailRewriteOutput.textContent = 'Could not generate a response. Please try again.';
            emailRewriteOutput.classList.remove('hidden');
        }
    } catch (error) {
        console.error('Error rewriting email:', error);
        emailRewriteOutput.textContent = `Error: Failed to get AI response. ${error.message}`;
        emailRewriteOutput.classList.remove('hidden');
    } finally {
        emailRewriteLoading.style.display = 'none';
        rewriteEmailButton.disabled = false;
    }
}

// Event listener for the new email rewrite button
rewriteEmailButton.addEventListener('click', rewriteEmailWithAI);
