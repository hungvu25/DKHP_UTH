// API Configuration
const API_BASE_URL = 'https://portal.ut.edu.vn/api/v1/dkhp';
const PROXY_URL = 'http://localhost:3000/api/proxy';
const USE_PROXY = true; // Set to false if you want to use direct API calls (will have CORS issues)

// State Management
let state = {
    authToken: localStorage.getItem('authToken') || '',
    currentDot: localStorage.getItem('currentDot') || null,
    registeredClasses: [],
    availableSubjects: [],
    searchResults: [],
    autoRegisterIntervals: {}, // Track auto-register intervals by class ID
    autoLoginInterval: null, // Track auto-login interval
    savedCredentials: null, // Saved username/password for auto relogin
    batchSubjects: [], // Subjects for batch registration (môn học)
    batchClassesCache: new Map(), // Cache classes by maHocPhan {maHocPhan: [classes]}
    batchSelectedClasses: new Map(), // Map of selected classes {idLopHocPhan: classInfo}
    batchAutoRegisterRunning: false // Track if batch auto-register is running

};

// Initialize App
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
    setupEventListeners();
    
    // Load token if exists
    if (state.authToken) {
        document.getElementById('authToken').value = state.authToken;
        
        // Restore currentDot in select if exists
        if (state.currentDot) {
            // Will be set after dots are loaded
        }
        
        // Auto load dots if token exists
        setTimeout(() => {
            loadDots();
        }, 500);
        
        // Start auto-login check if token exists
        startAutoLoginCheck();
    }
    
    // Load saved username and password if exists
    const savedUsername = localStorage.getItem('savedUsername');
    const savedPassword = localStorage.getItem('savedPassword');
    
    if (savedUsername) {
        document.getElementById('username').value = savedUsername;
        
        if (savedPassword) {
            try {
                const decodedPassword = atob(savedPassword);
                document.getElementById('password').value = decodedPassword;
                
                // Load into state for auto login
                state.savedCredentials = {
                    username: savedUsername,
                    password: decodedPassword
                };
                console.log('Loaded saved credentials for auto login');
            } catch (error) {
                console.error('Error loading saved password:', error);
                localStorage.removeItem('savedPassword');
            }
        }
    }
    
    // Initialize routing based on current URL
    const path = window.location.pathname;
    const viewMap = {
        '/registered': 'registered',
        '/available': 'available',
        '/search': 'search'
    };
    const viewName = viewMap[path] || 'registered';
    showView(viewName, false);
});

// Initialize App
function initializeApp() {
    // View will be set by routing
}

// Setup Event Listeners
function setupEventListeners() {
    // Auth
    document.getElementById('saveTokenBtn').addEventListener('click', saveToken);
    document.getElementById('loginBtn').addEventListener('click', loginWithCredentials);
    
    // Auth tabs
    document.querySelectorAll('.auth-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            const mode = e.currentTarget.dataset.authMode;
            switchAuthMode(mode);
        });
    });
    
    // Enter key for login
    document.getElementById('password').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            loginWithCredentials();
        }
    });
    
    // Navigation
    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            const view = e.currentTarget.dataset.view;
            showView(view);
        });
    });
    
    // Load Dots
    document.getElementById('loadDotsBtn').addEventListener('click', loadDots);
    document.getElementById('dotSelect').addEventListener('change', onDotChange);
    
    // Registered View
    document.getElementById('refreshRegisteredBtn').addEventListener('click', loadRegisteredClasses);
    
    // Available View
    document.getElementById('refreshAvailableBtn').addEventListener('click', loadAvailableSubjects);
    document.getElementById('searchAvailableInput').addEventListener('input', filterAvailableSubjects);
    
    // Search View
    document.getElementById('searchClassesBtn').addEventListener('click', searchClasses);
    document.getElementById('searchMaHocPhan').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            searchClasses();
        }
    });
    
    // Batch Register View
    document.getElementById('loadBatchSubjectsBtn').addEventListener('click', loadBatchSubjects);
    document.getElementById('startBatchRegisterBtn').addEventListener('click', startBatchRegister);
    document.getElementById('stopBatchRegisterBtn').addEventListener('click', stopBatchRegister);
    
    // Modal
    document.getElementById('closeModalBtn').addEventListener('click', closeModal);
    document.getElementById('cancelModalBtn').addEventListener('click', closeModal);
    document.getElementById('registerClassBtn').addEventListener('click', registerClass);
    
    // Close modal on outside click
    document.getElementById('classModal').addEventListener('click', (e) => {
        if (e.target.id === 'classModal') {
            closeModal();
        }
    });
}

// Switch Auth Mode
function switchAuthMode(mode) {
    // Update tabs
    document.querySelectorAll('.auth-tab').forEach(tab => {
        tab.classList.toggle('active', tab.dataset.authMode === mode);
    });
    
    // Update auth forms
    document.getElementById('tokenAuth').classList.toggle('active', mode === 'token');
    document.getElementById('loginAuth').classList.toggle('active', mode === 'login');
}

// Save Token
function saveToken() {
    const token = document.getElementById('authToken').value.trim();
    if (!token) {
        showToast('Vui lòng nhập token', 'error');
        return;
    }
    
    state.authToken = token;
    localStorage.setItem('authToken', token);
    showToast('Đã lưu token thành công', 'success');
}

// Check if token is valid by decoding JWT (quick check)
function isTokenValidByJWT(token) {
    if (!token) return false;
    
    try {
        // JWT format: header.payload.signature
        const parts = token.split('.');
        if (parts.length !== 3) return false;
        
        // Decode payload (base64)
        const payload = JSON.parse(atob(parts[1]));
        
        // Check expiration
        if (payload.exp) {
            const expTime = payload.exp * 1000; // Convert to milliseconds
            const currentTime = Date.now();
            // Check if token expires in next 5 seconds (buffer time)
            const isValid = expTime > (currentTime + 5000);
            if (!isValid) {
                console.log('Token expired by JWT check. Exp:', new Date(expTime), 'Now:', new Date(currentTime));
            }
            return isValid;
        }
        
        // If no exp field, assume token might be valid (will check with API)
        return true;
    } catch (error) {
        console.error('Error checking token validity by JWT:', error);
        return false;
    }
}

// Check if token is valid by calling API (more reliable)
let lastTokenCheck = null;
let lastTokenCheckTime = 0;
const TOKEN_CHECK_CACHE_TIME = 5000; // Cache result for 5 seconds

async function isTokenValidByAPI(token) {
    if (!token) return false;
    
    // Use cached result if checked recently
    const now = Date.now();
    if (lastTokenCheck !== null && (now - lastTokenCheckTime) < TOKEN_CHECK_CACHE_TIME) {
        return lastTokenCheck;
    }
    
    try {
        // Quick JWT check first
        if (!isTokenValidByJWT(token)) {
            lastTokenCheck = false;
            lastTokenCheckTime = now;
            return false;
        }
        
        // If JWT check passes, verify with API (use a lightweight endpoint)
        const url = 'http://localhost:3000/api/call/getDot';
        const fetchOptions = {
            method: 'GET',
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        };
        
        const response = await fetch(url, fetchOptions);
        const data = await response.json();
        
        // Token is valid if we get success or if error is not 401
        const isValid = data.success || (response.status !== 401);
        lastTokenCheck = isValid;
        lastTokenCheckTime = now;
        
        if (!isValid) {
            console.log('Token invalid by API check. Status:', response.status, 'Message:', data.message);
        }
        
        return isValid;
    } catch (error) {
        console.error('Error checking token validity by API:', error);
        // On error, assume token might be valid (don't want to relogin on network errors)
        return true;
    }
}

// Auto relogin function
async function autoRelogin() {
    // Try to get credentials from saved or input
    let username, password;
    
    if (state.savedCredentials && state.savedCredentials.username && state.savedCredentials.password) {
        username = state.savedCredentials.username;
        password = state.savedCredentials.password;
    } else {
        // Try to get from input fields
        username = document.getElementById('username')?.value?.trim();
        password = document.getElementById('password')?.value;
        
        if (!username || !password) {
            console.log('No credentials available for auto relogin');
            return false;
        }
        
        // Save for next time
        state.savedCredentials = { username, password };
        localStorage.setItem('savedUsername', username);
    }
    
    try {
        console.log('Auto relogin triggered...');
        const loginUrl = 'https://portal.ut.edu.vn/api/v1/user/login';
        let url, fetchOptions;
        
        if (USE_PROXY) {
            url = `${PROXY_URL}?url=${encodeURIComponent(loginUrl)}`;
            fetchOptions = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    username: username,
                    password: password
                })
            };
        } else {
            url = loginUrl;
            fetchOptions = {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Host': 'portal.ut.edu.vn',
                    'Origin': 'https://portal.ut.edu.vn',
                    'Referer': 'https://portal.ut.edu.vn/dashboard',
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                body: JSON.stringify({
                    username: username,
                    password: password
                })
            };
        }
        
        const response = await fetch(url, fetchOptions);
        const data = await response.json();
        
        // Try to get token
        let token = null;
        if (data.success) {
            if (data.token) {
                token = data.token;
            } else if (data.body && data.body.token) {
                token = data.body.token;
            } else if (data.body && typeof data.body === 'string' && data.body.length > 20) {
                token = data.body;
            }
        }
        
        if (token) {
            token = token.trim();
            state.authToken = token;
            localStorage.setItem('authToken', token);
            document.getElementById('authToken').value = token;
            console.log('Auto relogin successful');
            return true;
        } else {
            console.log('Auto relogin failed:', data.message);
            return false;
        }
    } catch (error) {
        console.error('Auto relogin error:', error);
        return false;
    }
}

// Start auto-login check interval
function startAutoLoginCheck() {
    // Clear existing interval if any
    if (state.autoLoginInterval) {
        clearInterval(state.autoLoginInterval);
    }
    
    // Show auto-login status indicator
    const statusIndicator = document.getElementById('autoLoginStatus');
    if (statusIndicator) {
        statusIndicator.classList.remove('hidden');
    }
    
    let checkCount = 0;
    let lastAPICheck = 0;
    
    // Check token validity every 1 second
    state.autoLoginInterval = setInterval(async () => {
        checkCount++;
        const token = state.authToken || document.getElementById('authToken')?.value?.trim();
        
        if (!token) {
            // No token, try to relogin if credentials available
            if (state.savedCredentials || (document.getElementById('username')?.value && document.getElementById('password')?.value)) {
                console.log('No token, attempting auto relogin...');
                await autoRelogin();
            } else {
                // No token and no credentials, stop checking
                console.log('No token and no credentials, stopping auto login check');
                stopAutoLoginCheck();
            }
            return;
        }
        
        // Quick JWT check first (every second)
        const jwtValid = isTokenValidByJWT(token);
        
        if (!jwtValid) {
            console.log('Token expired by JWT, attempting auto relogin...');
            // Try to get password from input if not in saved credentials
            if (!state.savedCredentials || !state.savedCredentials.password) {
                const password = document.getElementById('password')?.value;
                if (password) {
                    const username = document.getElementById('username')?.value?.trim() || state.savedCredentials?.username;
                    if (username) {
                        state.savedCredentials = { username, password };
                        console.log('Saved credentials from input fields');
                    }
                }
            }
            
            const success = await autoRelogin();
            if (success) {
                showToast('Token đã hết hạn. Đã tự động đăng nhập lại.', 'success');
            } else {
                // Only show error if we don't have credentials
                if (!state.savedCredentials || !state.savedCredentials.password) {
                    showToast('Token đã hết hạn. Vui lòng nhập lại mật khẩu để tự động đăng nhập.', 'warning');
                } else {
                    showToast('Token đã hết hạn. Không thể tự động đăng nhập lại. Vui lòng đăng nhập thủ công.', 'error');
                }
            }
            return;
        }
        
        // API check every 10 seconds (to avoid too many requests)
        const now = Date.now();
        if (now - lastAPICheck > 10000) {
            lastAPICheck = now;
            console.log(`Auto login check #${checkCount}: Checking token with API...`);
            
            const apiValid = await isTokenValidByAPI(token);
            if (!apiValid) {
                console.log('Token invalid by API check, attempting auto relogin...');
                // Try to get password from input if not in saved credentials
                if (!state.savedCredentials || !state.savedCredentials.password) {
                    const password = document.getElementById('password')?.value;
                    if (password) {
                        const username = document.getElementById('username')?.value?.trim() || state.savedCredentials?.username;
                        if (username) {
                            state.savedCredentials = { username, password };
                        }
                    }
                }
                
                const success = await autoRelogin();
                if (success) {
                    showToast('Token không hợp lệ. Đã tự động đăng nhập lại.', 'success');
                } else {
                    if (!state.savedCredentials || !state.savedCredentials.password) {
                        showToast('Token không hợp lệ. Vui lòng nhập lại mật khẩu để tự động đăng nhập.', 'warning');
                    } else {
                        showToast('Token không hợp lệ. Không thể tự động đăng nhập lại. Vui lòng đăng nhập thủ công.', 'error');
                    }
                }
            } else {
                console.log(`Auto login check #${checkCount}: Token is valid`);
            }
        }
    }, 1000); // Check every 1 second
    
    console.log('Auto login check started');
}

// Stop auto-login check
function stopAutoLoginCheck() {
    if (state.autoLoginInterval) {
        clearInterval(state.autoLoginInterval);
        state.autoLoginInterval = null;
    }
    
    // Hide auto-login status indicator
    const statusIndicator = document.getElementById('autoLoginStatus');
    if (statusIndicator) {
        statusIndicator.classList.add('hidden');
    }
    
    console.log('Auto login check stopped');
}

// Login with Username and Password
async function loginWithCredentials() {
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    
    if (!username || !password) {
        showToast('Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu', 'error');
        return;
    }
    
    try {
        showLoading(true);
        
        // Call through local server (runs on machine)
        const url = 'http://localhost:3000/api/call/login';
        const fetchOptions = {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                username: username,
                password: password
            })
        };
        
        console.log('[CLIENT] Login request');
        
        const response = await fetch(url, fetchOptions);
        const data = await response.json();
        
        showLoading(false);
        
        // Try to get token from different possible locations (prioritize data.token)
        let token = null;
        if (data.success) {
            // Priority 1: token directly in response (most common)
            if (data.token) {
                token = data.token;
            }
            // Priority 2: token in body object
            else if (data.body && data.body.token) {
                token = data.body.token;
            }
            // Priority 3: body is the token string itself
            else if (data.body && typeof data.body === 'string' && data.body.length > 20) {
                token = data.body;
            }
            // Priority 4: token in Authorization header
            else if (response.headers.get('authorization')) {
                const authHeader = response.headers.get('authorization');
                token = authHeader.replace('Bearer ', '');
            }
        }
        
        if (token) {
            // Clean token (remove any whitespace)
            token = token.trim();
            
            // Save token to state and localStorage
            state.authToken = token;
            localStorage.setItem('authToken', token);
            
            // Save credentials for auto relogin
            if (username && password) {
                state.savedCredentials = {
                    username: username,
                    password: password
                };
                localStorage.setItem('savedUsername', username);
                
                // Save password if "Remember password" is checked
                const rememberPassword = document.getElementById('rememberPassword')?.checked;
                if (rememberPassword) {
                    // Simple encoding (not secure, but better than plain text)
                    try {
                        const encodedPassword = btoa(password);
                        localStorage.setItem('savedPassword', encodedPassword);
                        console.log('Password saved for auto login');
                    } catch (error) {
                        console.error('Error saving password:', error);
                    }
                } else {
                    // Remove saved password if unchecked
                    localStorage.removeItem('savedPassword');
                }
            }
            
            // Update token input field
            document.getElementById('authToken').value = token;
            
            console.log('Token saved successfully:', token.substring(0, 20) + '...');
            
            showToast('Đăng nhập thành công! Token đã được lưu tự động.', 'success');
            
            // Start auto-login checker
            startAutoLoginCheck();
            
            // Switch to token mode to show the token
            setTimeout(() => {
                switchAuthMode('token');
                // Auto load dots after login
                loadDots();
            }, 1000);
        } else {
            console.log('Login response:', data);
            showToast(data.message || 'Đăng nhập thất bại. Không tìm thấy token trong response.', 'error');
        }
    } catch (error) {
        showLoading(false);
        console.error('Login error:', error);
        if (error.message.includes('Failed to fetch') && USE_PROXY) {
            showToast('Không thể kết nối đến proxy server. Vui lòng chạy: npm start', 'error');
        } else {
            showToast(`Lỗi đăng nhập: ${error.message}`, 'error');
        }
    }
}

// Show View
function showView(viewName, updateUrl = true) {
    // Hide all views
    document.querySelectorAll('.view').forEach(view => {
        view.classList.remove('active');
    });
    
    // Remove active from nav items
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    
    // Show selected view
    document.getElementById(`${viewName}View`).classList.add('active');
    document.querySelector(`[data-view="${viewName}"]`).classList.add('active');
    
    // Update URL
    if (updateUrl) {
        const viewMap = {
            'registered': '/registered',
            'available': '/available',
            'search': '/search',
            'batch': '/batch'
        };
        const path = viewMap[viewName] || '/';
        window.history.pushState({ view: viewName }, '', path);
    }
    
    // Load data for view if we have currentDot
    // If no currentDot but we have token, loadDots will handle it
    if (state.currentDot) {
        if (viewName === 'registered') {
            loadRegisteredClasses();
        } else if (viewName === 'available') {
            loadAvailableSubjects();
        } else if (viewName === 'batch') {
            loadBatchSubjects();
        }
    } else if (state.authToken) {
        // If we have token but no currentDot, try to load dots first
        // The dots loading will auto-select and trigger data loading
        loadDots();
    }
}

// Handle browser back/forward buttons
window.addEventListener('popstate', (event) => {
    if (event.state && event.state.view) {
        showView(event.state.view, false);
    } else {
        // Parse URL to determine view
        const path = window.location.pathname;
        const viewMap = {
            '/registered': 'registered',
            '/available': 'available',
            '/search': 'search'
        };
        const viewName = viewMap[path] || 'registered';
        showView(viewName, false);
    }
});

// API Call Helper
async function apiCall(endpoint, options = {}) {
    // Get token from state or input field
    let token = state.authToken || document.getElementById('authToken')?.value?.trim();
    
    if (!token) {
        showToast('Vui lòng nhập và lưu token trước hoặc đăng nhập', 'error');
        throw new Error('No auth token');
    }
    
    // Ensure token doesn't have "Bearer " prefix (we'll add it)
    token = token.replace(/^Bearer\s+/i, '').trim();
    
    // Remove leading slash from endpoint if exists
    const cleanEndpoint = endpoint.startsWith('/') ? endpoint.substring(1) : endpoint;
    
    // Always call through local server (runs on machine, not browser)
    const url = `http://localhost:3000/api/call/${cleanEndpoint}`;
    const method = options.method || 'GET';
    
    const fetchOptions = {
        method: method,
        headers: {
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'application/json'
        }
    };
    
    console.log('[CLIENT] API Call:', method, cleanEndpoint);
    
    // Add body for POST, PUT, PATCH
    if (['POST', 'PUT', 'PATCH'].includes(method.toUpperCase())) {
        fetchOptions.body = options.body || JSON.stringify({});
    }
    
    try {
        showLoading(true);
        const response = await fetch(url, fetchOptions);
        
        const data = await response.json();
        showLoading(false);
        
        if (!data.success && data.message) {
            showToast(data.message, 'error');
        }
        
        return data;
    } catch (error) {
        showLoading(false);
        if (error.message.includes('Failed to fetch')) {
            showToast('Không thể kết nối đến server. Vui lòng đảm bảo server đang chạy!', 'error');
        } else {
            showToast(`Lỗi: ${error.message}`, 'error');
        }
        throw error;
    }
}

// Load Dots
async function loadDots() {
    try {
        const data = await apiCall('/getDot');
        
        if (data.success && data.body) {
            const select = document.getElementById('dotSelect');
            select.innerHTML = '<option value="">-- Chọn đợt --</option>';
            
            let hasOpenDot = false;
            data.body.forEach(dot => {
                const option = document.createElement('option');
                option.value = dot.id;
                option.textContent = `${dot.tenHocKy} ${dot.isDangKyHocPhan ? '(Đang mở)' : ''}`;
                if (dot.isDangKyHocPhan) {
                    option.dataset.isOpen = 'true';
                    hasOpenDot = true;
                }
                select.appendChild(option);
            });
            
            select.disabled = false;
            
            // Try to restore saved currentDot first
            if (state.currentDot) {
                const savedOption = select.querySelector(`option[value="${state.currentDot}"]`);
                if (savedOption) {
                    select.value = state.currentDot;
                    // Trigger change event to auto-load data
                    const changeEvent = new Event('change');
                    select.dispatchEvent(changeEvent);
                    showToast('Đã tải danh sách đợt đăng ký và khôi phục đợt đã chọn', 'success');
                    return;
                }
            }
            
            // Auto-select the first open dot if available
            if (hasOpenDot) {
                const openOption = select.querySelector('option[data-is-open="true"]');
                if (openOption) {
                    select.value = openOption.value;
                    // Trigger change event to auto-load data
                    const changeEvent = new Event('change');
                    select.dispatchEvent(changeEvent);
                }
            }
            
            showToast('Đã tải danh sách đợt đăng ký' + (hasOpenDot ? ' và tự động chọn đợt đang mở' : ''), 'success');
        }
    } catch (error) {
        console.error('Error loading dots:', error);
        // Don't show error toast if it's just missing token (user hasn't logged in yet)
        if (error.message && !error.message.includes('No auth token')) {
            showToast('Không thể tải danh sách đợt đăng ký. Vui lòng kiểm tra token.', 'error');
        }
    }
}

// On Dot Change
function onDotChange(e) {
    const dotId = e.target.value;
    if (!dotId) {
        state.currentDot = null;
        localStorage.removeItem('currentDot');
        return;
    }
    
    state.currentDot = dotId;
    localStorage.setItem('currentDot', dotId);
    
    const currentView = document.querySelector('.view.active')?.id?.replace('View', '');
    
    if (currentView === 'registered') {
        loadRegisteredClasses();
    } else if (currentView === 'available') {
        loadAvailableSubjects();
    } else if (currentView === 'batch') {
        loadBatchSubjects();
    }
}

// Load Registered Classes
async function loadRegisteredClasses() {
    if (!state.currentDot) {
        showToast('Vui lòng chọn đợt đăng ký trước', 'warning');
        return;
    }
    
    try {
        const data = await apiCall(`/getLHPDaDangKy?idDot=${state.currentDot}`);
        
        if (data.success && data.body) {
            state.registeredClasses = data.body;
            renderRegisteredClasses();
            
            // Refresh search results if we're on search view to update hidden class status
            const currentView = document.querySelector('.view.active')?.id;
            if (currentView === 'searchView' && state.searchResults.length > 0) {
                renderSearchResults();
            }
        } else {
            state.registeredClasses = [];
            renderRegisteredClasses();
            
            // Refresh search results
            const currentView = document.querySelector('.view.active')?.id;
            if (currentView === 'searchView' && state.searchResults.length > 0) {
                renderSearchResults();
            }
        }
    } catch (error) {
        console.error('Error loading registered classes:', error);
    }
}

// Render Registered Classes
function renderRegisteredClasses() {
    const container = document.getElementById('registeredList');
    
    if (state.registeredClasses.length === 0) {
        container.innerHTML = '<div class="card"><p style="text-align: center; color: var(--text-secondary);">Chưa có học phần nào được đăng ký</p></div>';
        return;
    }
    
    container.innerHTML = state.registeredClasses.map(item => {
        // Extract mã học phần từ mã lớp học phần (thường là 10 ký tự đầu)
        const maHocPhan = item.maLopHocPhan ? item.maLopHocPhan.substring(0, 10) : 'N/A';
        
        return `
        <div class="card">
            <div class="card-header">
                <div>
                    <div class="card-title">${item.tenMonHoc}</div>
                    <div class="card-subtitle" style="display: flex; align-items: center; gap: 10px; margin-top: 8px; flex-wrap: wrap;">
                        <span style="display: inline-flex; align-items: center; gap: 6px; padding: 4px 12px; background: #eef2ff; border-radius: 6px; font-weight: 600; color: var(--primary-color); font-size: 14px;">
                            <i class="fas fa-barcode"></i> Mã HP: <strong>${maHocPhan}</strong>
                        </span>
                        <span style="color: var(--text-secondary);">|</span>
                        <span style="color: var(--text-secondary); font-size: 13px;">Mã LHP: ${item.maLopHocPhan}</span>
                    </div>
                </div>
                <span class="card-badge ${getStatusBadgeClass(item.tenTrangThaiDangKy)}">
                    ${item.tenTrangThaiDangKy}
                </span>
            </div>
            <div class="card-body">
                <div class="card-info" style="grid-column: 1 / -1; padding: 12px; background: #f8fafc; border-radius: 8px; border: 2px solid #eef2ff; margin-bottom: 10px;">
                    <div style="display: flex; align-items: center; justify-content: space-between;">
                        <div>
                            <span class="card-info-label" style="display: block; margin-bottom: 5px; font-size: 12px; color: var(--text-secondary);">
                                <i class="fas fa-barcode"></i> Mã học phần
                            </span>
                            <span class="card-info-value" style="color: var(--primary-color); font-weight: 700; font-size: 20px; letter-spacing: 1px;">${maHocPhan}</span>
                        </div>
                        <div style="text-align: right;">
                            <span class="card-info-label" style="display: block; margin-bottom: 5px; font-size: 12px; color: var(--text-secondary);">
                                Mã lớp học phần
                            </span>
                            <span class="card-info-value" style="font-weight: 600; font-size: 16px;">${item.maLopHocPhan}</span>
                        </div>
                    </div>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Lớp dự kiến</span>
                    <span class="card-info-value">${item.lopDuKien || 'N/A'}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Số tín chỉ</span>
                    <span class="card-info-value">${item.soTinChi}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Mức học phí</span>
                    <span class="card-info-value">${formatCurrency(item.mucHocPhi)}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Ngày đăng ký</span>
                    <span class="card-info-value">${formatDate(item.ngayDangKy)}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Trạng thái lớp</span>
                    <span class="card-info-value">${item.tenTrangThaiLopHocPhan}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Đã đóng học phí</span>
                    <span class="card-info-value">${item.daDongHocPhi ? 'Có' : 'Chưa'}</span>
                </div>
            </div>
            <div class="card-actions">
                <button class="btn btn-primary" onclick="searchClassesBySubject('${maHocPhan}')">
                    <i class="fas fa-search"></i> Tìm Lớp Cùng Mã Học Phần
                </button>
                ${item.isAllowCancel ? `
                    <button class="btn btn-danger" onclick="cancelRegistration(${item.id})">
                        <i class="fas fa-times"></i> Hủy Đăng Ký
                    </button>
                ` : ''}
            </div>
        </div>
    `;
    }).join('');
}

// Load Available Subjects
async function loadAvailableSubjects() {
    if (!state.currentDot) {
        showToast('Vui lòng chọn đợt đăng ký trước', 'warning');
        return;
    }
    
    try {
        const data = await apiCall(`/getHocPhanHocMoi?idDot=${state.currentDot}`);
        
        if (data.success && data.body) {
            state.availableSubjects = data.body;
            renderAvailableSubjects();
        } else {
            state.availableSubjects = [];
            renderAvailableSubjects();
        }
    } catch (error) {
        console.error('Error loading available subjects:', error);
    }
}

// Render Available Subjects
function renderAvailableSubjects(filtered = null) {
    const container = document.getElementById('availableList');
    const subjects = filtered || state.availableSubjects;
    
    if (subjects.length === 0) {
        container.innerHTML = '<div class="card"><p style="text-align: center; color: var(--text-secondary);">Không có học phần nào</p></div>';
        return;
    }
    
    container.innerHTML = subjects.map(item => `
        <div class="card">
            <div class="card-header">
                <div>
                    <div class="card-title">${item.tenHocPhan}</div>
                    <div class="card-subtitle" style="font-weight: 600; color: var(--primary-color); font-size: 16px; margin-top: 5px;">
                        <i class="fas fa-barcode"></i> Mã học phần: ${item.maHocPhan}
                    </div>
                </div>
                <span class="card-badge ${item.isBatBuoc ? 'badge-danger' : 'badge-info'}">
                    ${item.isBatBuoc ? 'Bắt buộc' : 'Tự chọn'}
                </span>
            </div>
            <div class="card-body">
                <div class="card-info">
                    <span class="card-info-label">Mã học phần</span>
                    <span class="card-info-value" style="color: var(--primary-color); font-weight: 700; font-size: 16px;">${item.maHocPhan}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Số tín chỉ</span>
                    <span class="card-info-value">${item.soTinChi}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Điểm tổng kết</span>
                    <span class="card-info-value">${item.diemTongKet || 'Chưa có'}</span>
                </div>
                ${item.hocPhanTruoc ? `
                    <div class="card-info">
                        <span class="card-info-label">Học phần trước</span>
                        <span class="card-info-value" style="font-size: 12px;">${item.tenHocPhanTruoc || item.hocPhanTruoc}</span>
                    </div>
                ` : ''}
                ${item.hocPhanTienQuyet ? `
                    <div class="card-info">
                        <span class="card-info-label">Học phần tiên quyết</span>
                        <span class="card-info-value" style="font-size: 12px;">${item.tenHocPhanTienQuyet || item.hocPhanTienQuyet}</span>
                    </div>
                ` : ''}
                ${item.hocPhanSongHanh ? `
                    <div class="card-info">
                        <span class="card-info-label">Học phần song hành</span>
                        <span class="card-info-value" style="font-size: 12px;">${item.tenHocPhanSongHanh || item.hocPhanSongHanh}</span>
                    </div>
                ` : ''}
            </div>
            <div class="card-actions">
                <button class="btn btn-primary" onclick="searchClassesBySubject('${item.maHocPhan}')">
                    <i class="fas fa-search"></i> Tìm Lớp
                </button>
            </div>
        </div>
    `).join('');
}

// Filter Available Subjects
function filterAvailableSubjects(e) {
    const searchTerm = e.target.value.toLowerCase();
    const filtered = state.availableSubjects.filter(subject => 
        subject.tenHocPhan.toLowerCase().includes(searchTerm) ||
        subject.maHocPhan.toLowerCase().includes(searchTerm)
    );
    renderAvailableSubjects(filtered);
}

// Search Classes
async function searchClasses() {
    const maHocPhan = document.getElementById('searchMaHocPhan').value.trim();
    
    if (!maHocPhan) {
        showToast('Vui lòng nhập mã học phần', 'warning');
        return;
    }
    
    if (!state.currentDot) {
        showToast('Vui lòng chọn đợt đăng ký trước', 'warning');
        return;
    }
    
    await searchClassesBySubject(maHocPhan);
}

// Search Classes by Subject
async function searchClassesBySubject(maHocPhan) {
    if (!state.currentDot) {
        showToast('Vui lòng chọn đợt đăng ký trước', 'warning');
        return;
    }
    
    // Switch to search view
    showView('search');
    document.getElementById('searchMaHocPhan').value = maHocPhan;
    
    try {
        const url = `/getLopHocPhanChoDangKy?idDot=${state.currentDot}&maHocPhan=${maHocPhan}&isLocTrung=false&isLocTrungWithoutElearning=false`;
        const data = await apiCall(url);
        
        if (data.success && data.body) {
            state.searchResults = data.body;
            renderSearchResults();
        } else {
            state.searchResults = [];
            renderSearchResults();
        }
    } catch (error) {
        console.error('Error searching classes:', error);
    }
}

// Check if a class with same subject code is already registered
function getRegisteredClassBySubjectCode(maHocPhan) {
    if (!maHocPhan || !state.registeredClasses || !Array.isArray(state.registeredClasses) || state.registeredClasses.length === 0) {
        return null;
    }
    
    try {
        const found = state.registeredClasses.find(registered => {
            if (!registered || !registered.maLopHocPhan) {
                return false;
            }
            const registeredMaHocPhan = registered.maLopHocPhan.substring(0, 10);
            return registeredMaHocPhan === maHocPhan;
        });
        return found || null;
    } catch (error) {
        console.error('Error in getRegisteredClassBySubjectCode:', error);
        return null;
    }
}

// Render Search Results
function renderSearchResults() {
    const container = document.getElementById('searchResults');
    
    if (state.searchResults.length === 0) {
        container.innerHTML = '<div class="card"><p style="text-align: center; color: var(--text-secondary);">Không tìm thấy lớp học phần nào</p></div>';
        return;
    }
    
    container.innerHTML = state.searchResults.map(item => {
        // Safety check
        if (!item || !item.maLopHocPhan) {
            return '';
        }
        
        // Extract mã học phần từ mã lớp học phần (thường là 10 ký tự đầu)
        const maHocPhan = item.maLopHocPhan.substring(0, 10);
        const isAutoRegistering = state.autoRegisterIntervals[item.id] ? true : false;
        
        // Check if there's a registered class with the same subject code
        const registeredClass = getRegisteredClassBySubjectCode(maHocPhan);
        const hasRegisteredClass = registeredClass !== null && registeredClass !== undefined && registeredClass.id && registeredClass.maLopHocPhan;
        
        // Check if this is the exact same class that's already registered
        const isCurrentClass = hasRegisteredClass && registeredClass.maLopHocPhan === item.maLopHocPhan;
        const isDifferentClass = hasRegisteredClass && !isCurrentClass;
        
        return `
        <div class="card">
            <div class="card-header">
                <div>
                    <div class="card-title">${item.tenMonHoc}</div>
                    <div class="card-subtitle" style="display: flex; align-items: center; gap: 10px; margin-top: 5px;">
                        <span style="font-weight: 600; color: var(--primary-color); font-size: 16px;">
                            <i class="fas fa-barcode"></i> Mã HP: ${maHocPhan}
                        </span>
                        <span style="color: var(--text-secondary);">|</span>
                        <span>Mã LHP: ${item.maLopHocPhan}</span>
                    </div>
                </div>
                <span class="card-badge ${item.choDangKy ? 'badge-success' : 'badge-danger'}">
                    ${item.tenTrangThai}
                </span>
            </div>
            <div class="card-body">
                <div class="card-info">
                    <span class="card-info-label">Mã học phần</span>
                    <span class="card-info-value" style="color: var(--primary-color); font-weight: 700; font-size: 16px;">${maHocPhan}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Mã lớp học phần</span>
                    <span class="card-info-value">${item.maLopHocPhan}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Lớp dự kiến</span>
                    <span class="card-info-value">${item.lopDuKien || 'N/A'}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Tỷ lệ đăng ký</span>
                    <span class="card-info-value">${item.isHienPhanTram ? item.phanTramDangKy + '%' : 'N/A'}</span>
                </div>
                <div class="card-info">
                    <span class="card-info-label">Cảnh báo</span>
                    <span class="card-info-value">${item.isCanhBao ? 'Có' : 'Không'}</span>
                </div>
                ${isCurrentClass ? `
                    <div class="card-info" style="grid-column: 1 / -1; padding: 12px; background: #d1fae5; border-radius: 8px; border: 2px solid #10b981; margin-top: 10px;">
                        <div style="display: flex; align-items: center; gap: 8px; color: #065f46;">
                            <i class="fas fa-check-circle"></i>
                            <span style="font-weight: 600;">Bạn đang ở lớp này</span>
                        </div>
                    </div>
                ` : isDifferentClass && registeredClass ? `
                    <div class="card-info" style="grid-column: 1 / -1; padding: 12px; background: #fef3c7; border-radius: 8px; border: 2px solid #f59e0b; margin-top: 10px;">
                        <div style="display: flex; align-items: center; gap: 8px; color: #92400e;">
                            <i class="fas fa-exclamation-triangle"></i>
                            <span style="font-weight: 600;">Đã đăng ký lớp khác cùng mã học phần: ${registeredClass.maLopHocPhan || 'N/A'}</span>
                        </div>
                    </div>
                ` : ''}
            </div>
            <div class="card-actions">
                <button class="btn btn-secondary" onclick="viewClassDetail(${item.id})">
                    <i class="fas fa-info-circle"></i> Chi Tiết
                </button>
                ${isCurrentClass ? `
                    <button class="btn btn-success" disabled style="opacity: 0.6; cursor: not-allowed;">
                        <i class="fas fa-check-circle"></i> Đã Đăng Ký
                    </button>
                ` : isDifferentClass && registeredClass && registeredClass.id && registeredClass.maLopHocPhan ? `
                    <button class="btn btn-warning" onclick="registerWithReplace(${item.id}, '${item.maLopHocPhan}', '${item.tenMonHoc}', ${registeredClass.id}, '${registeredClass.maLopHocPhan}')" title="Đã đăng ký lớp ${registeredClass.maLopHocPhan}. Click để hủy lớp cũ và đăng ký lớp này">
                        <i class="fas fa-exchange-alt"></i> Đăng Ký (Thay lớp ${registeredClass.maLopHocPhan})
                    </button>
                ` : `
                    <button class="btn btn-success" onclick="registerClassDirectly(${item.id}, '${item.maLopHocPhan}', '${item.tenMonHoc}')">
                        <i class="fas fa-check"></i> Đăng Ký
                    </button>
                `}
                <button class="btn ${isAutoRegistering ? 'btn-warning' : 'btn-primary'}" 
                        onclick="${isAutoRegistering ? `stopAutoRegister(${item.id})` : `startAutoRegister(${item.id}, '${item.maLopHocPhan}', '${item.tenMonHoc}')`}" 
                        id="autoRegisterBtn_${item.id}">
                    <i class="fas ${isAutoRegistering ? 'fa-stop' : 'fa-sync-alt'}"></i> 
                    ${isAutoRegistering ? 'Dừng Auto (Đang chạy...)' : 'Tự Động Đăng Ký'}
                </button>
            </div>
        </div>
    `;
    }).join('');
}

// View Class Detail
async function viewClassDetail(idLopHocPhan) {
    try {
        const data = await apiCall(`/getLopHocPhanDetail?idLopHocPhan=${idLopHocPhan}`);
        
        const modal = document.getElementById('classModal');
        const modalBody = document.getElementById('classModalBody');
        
        if (data.success && data.body && data.body.length > 0) {
            const detail = data.body[0];
            modalBody.innerHTML = `
                <div class="card-body">
                    ${Object.entries(detail).map(([key, value]) => `
                        <div class="card-info">
                            <span class="card-info-label">${formatLabel(key)}</span>
                            <span class="card-info-value">${value || 'N/A'}</span>
                        </div>
                    `).join('')}
                </div>
            `;
        } else {
            modalBody.innerHTML = '<p style="text-align: center; color: var(--text-secondary);">Không có thông tin chi tiết</p>';
        }
        
        modal.classList.remove('hidden');
    } catch (error) {
        console.error('Error loading class detail:', error);
    }
}

// Open Register Modal
function openRegisterModal(idLopHocPhan, maLopHocPhan, tenMonHoc) {
    const modal = document.getElementById('classModal');
    const modalBody = document.getElementById('classModalBody');
    const registerBtn = document.getElementById('registerClassBtn');
    
    modalBody.innerHTML = `
        <div style="padding: 20px;">
            <h4 style="margin-bottom: 15px;">Xác nhận đăng ký</h4>
            <p><strong>Mã lớp học phần:</strong> ${maLopHocPhan}</p>
            <p><strong>Tên môn học:</strong> ${tenMonHoc}</p>
            <p style="color: var(--text-secondary); font-size: 14px; margin-top: 15px;">
                <i class="fas fa-info-circle"></i> Lưu ý: Bạn cần giải reCAPTCHA để đăng ký. 
                Vui lòng mở Developer Tools (F12) và lấy giá trị g-recaptcha-response từ trang web chính.
            </p>
            <div class="form-group" style="margin-top: 20px;">
                <label>g-recaptcha-response (tùy chọn)</label>
                <input type="text" id="recaptchaResponse" placeholder="Nhập g-recaptcha-response nếu có" class="form-input">
            </div>
        </div>
    `;
    
    registerBtn.dataset.idLopHocPhan = idLopHocPhan;
    modal.classList.remove('hidden');
}

// Register Class Directly (without modal)
async function registerClassDirectly(idLopHocPhan, maLopHocPhan, tenMonHoc) {
    try {
        showLoading(true);
        const url = `/dangKyLopHocPhan?idLopHocPhan=${idLopHocPhan}`;
        
        const data = await apiCall(url, {
            method: 'POST',
            body: JSON.stringify({})
        });
        
        showLoading(false);
        
        if (data.success) {
            showToast('Đăng ký thành công!', 'success');
            // Refresh registered classes and search results
            if (state.currentDot) {
                // Load registered classes first
                await loadRegisteredClasses();
                // Then refresh search results to show updated status
                const currentMaHocPhan = document.getElementById('searchMaHocPhan')?.value;
                if (currentMaHocPhan) {
                    await searchClassesBySubject(currentMaHocPhan);
                }
            }
        } else {
            showToast(data.message || 'Đăng ký thất bại', 'error');
        }
    } catch (error) {
        showLoading(false);
        console.error('Error registering class:', error);
    }
}

// Register Class with Replace (cancel old class and register new one)
async function registerWithReplace(newIdLopHocPhan, newMaLopHocPhan, tenMonHoc, oldIdDangKy, oldMaLopHocPhan) {
    try {
        showLoading(true);
        
        // Step 1: Cancel old registration
        const cancelData = await apiCall(`/huyDangKy?idDangKy=${oldIdDangKy}`, {
            method: 'DELETE'
        });
        
        if (!cancelData.success) {
            // If cancel fails, try to register new class anyway (maybe old class was already cancelled)
            console.warn('Failed to cancel old class, but continuing with registration:', cancelData.message);
        } else {
            // Wait a bit before registering new class
            await new Promise(resolve => setTimeout(resolve, 300));
        }
        
        // Step 2: Register new class
        const registerData = await apiCall(`/dangKyLopHocPhan?idLopHocPhan=${newIdLopHocPhan}`, {
            method: 'POST',
            body: JSON.stringify({})
        });
        
        showLoading(false);
        
        if (registerData.success) {
            showToast('🎉 Đã thay thế lớp thành công!', 'success');
            // Refresh registered classes and search results
            if (state.currentDot) {
                // Load registered classes first
                await loadRegisteredClasses();
                // Then refresh search results to show updated status
                const currentMaHocPhan = document.getElementById('searchMaHocPhan')?.value;
                if (currentMaHocPhan) {
                    await searchClassesBySubject(currentMaHocPhan);
                }
            }
        } else {
            showToast(registerData.message || 'Đăng ký lớp mới thất bại. Lớp cũ đã được hủy.', 'error');
            // Refresh to update status
            if (state.currentDot) {
                await loadRegisteredClasses();
                const currentMaHocPhan = document.getElementById('searchMaHocPhan')?.value;
                if (currentMaHocPhan) {
                    await searchClassesBySubject(currentMaHocPhan);
                }
            }
        }
    } catch (error) {
        showLoading(false);
        console.error('Error in registerWithReplace:', error);
        showToast(`Lỗi: ${error.message}`, 'error');
    }
}

// Register Class (from modal)
async function registerClass() {
    const idLopHocPhan = document.getElementById('registerClassBtn').dataset.idLopHocPhan;
    const recaptchaResponse = document.getElementById('recaptchaResponse')?.value || '';
    
    if (!idLopHocPhan) {
        showToast('Không tìm thấy ID lớp học phần', 'error');
        return;
    }
    
    try {
        let url = `/dangKyLopHocPhan?idLopHocPhan=${idLopHocPhan}`;
        if (recaptchaResponse) {
            url += `&g-recaptcha-response=${encodeURIComponent(recaptchaResponse)}`;
        }
        
        const data = await apiCall(url, {
            method: 'POST',
            body: JSON.stringify({})
        });
        
        if (data.success) {
            showToast('Đăng ký thành công!', 'success');
            closeModal();
            // Refresh registered classes
            if (state.currentDot) {
                setTimeout(() => loadRegisteredClasses(), 1000);
            }
        } else {
            showToast(data.message || 'Đăng ký thất bại', 'error');
        }
    } catch (error) {
        console.error('Error registering class:', error);
    }
}

// Cancel Registration
async function cancelRegistration(idDangKy) {
    if (!confirm('Bạn có chắc chắn muốn hủy đăng ký học phần này?')) {
        return;
    }
    
    try {
        const data = await apiCall(`/huyDangKy?idDangKy=${idDangKy}`, {
            method: 'DELETE'
        });
        
        if (data.success) {
            showToast('Hủy đăng ký thành công!', 'success');
            // Refresh registered classes
            setTimeout(() => loadRegisteredClasses(), 1000);
        } else {
            showToast(data.message || 'Hủy đăng ký thất bại', 'error');
        }
    } catch (error) {
        console.error('Error canceling registration:', error);
    }
}

// Start Auto Register (Server-side)
async function startAutoRegister(idLopHocPhan, maLopHocPhan, tenMonHoc) {
    if (state.autoRegisterIntervals[idLopHocPhan]) {
        showToast('Tự động đăng ký đã đang chạy cho lớp này', 'warning');
        return;
    }
    
    if (!confirm(`Bắt đầu tự động đăng ký cho lớp:\n${tenMonHoc}\nMã: ${maLopHocPhan}\n\nTool sẽ chạy trên SERVER để đăng ký liên tục với tốc độ tối đa!`)) {
        return;
    }
    
    try {
        // Call server to start auto-register
        const response = await fetch('http://localhost:3000/api/auto-register/start', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                idLopHocPhan,
                maLopHocPhan,
                tenMonHoc,
                token: state.authToken,
                interval: 450 // 450ms between requests
            })
        });
        
        const result = await response.json();
        
        if (result.success) {
            showToast(`✅ Server đang tự động đăng ký cho ${tenMonHoc}...`, 'success');
            
            // Mark as running
            state.autoRegisterIntervals[idLopHocPhan] = true;
            
            // Update button
            const btn = document.getElementById(`autoRegisterBtn_${idLopHocPhan}`);
            if (btn) {
                btn.innerHTML = `<i class="fas fa-stop"></i> Dừng Auto (SERVER)`;
                btn.classList.remove('btn-primary');
                btn.classList.add('btn-warning');
                btn.onclick = () => stopAutoRegister(idLopHocPhan);
            }
            
            // Start polling status from server
            startStatusPolling(idLopHocPhan, tenMonHoc);
        } else {
            showToast(`Lỗi: ${result.message}`, 'error');
        }
    } catch (error) {
        console.error('Error starting auto-register:', error);
        showToast('Lỗi kết nối đến server', 'error');
    }
}

// Poll status from server
function startStatusPolling(idLopHocPhan, tenMonHoc) {
    const pollInterval = setInterval(async () => {
        try {
            const response = await fetch(`http://localhost:3000/api/auto-register/status/${idLopHocPhan}`);
            const status = await response.json();
            
            if (!status.running) {
                clearInterval(pollInterval);
                delete state.autoRegisterIntervals[idLopHocPhan];
                
                const btn = document.getElementById(`autoRegisterBtn_${idLopHocPhan}`);
                
                if (status.status === 'success') {
                    if (btn) {
                        btn.innerHTML = `<i class="fas fa-check"></i> Thành Công!`;
                        btn.classList.remove('btn-warning');
                        btn.classList.add('btn-success');
                        btn.disabled = true;
                    }
                    showToast(`🎉 ${status.successMessage || 'Đăng ký thành công!'} - ${tenMonHoc}`, 'success');
                    
                    // Refresh data
                    setTimeout(() => {
                        loadRegisteredClasses();
                        const currentMaHocPhan = document.getElementById('searchMaHocPhan')?.value;
                        if (currentMaHocPhan) {
                            searchClassesBySubject(currentMaHocPhan);
                        }
                    }, 1000);
                } else if (status.status === 'already_registered') {
                    if (btn) {
                        btn.innerHTML = `<i class="fas fa-check"></i> Đã Đăng Ký`;
                        btn.classList.remove('btn-warning');
                        btn.classList.add('btn-success');
                        btn.disabled = true;
                    }
                    showToast(`✅ Đã đăng ký thành công - ${tenMonHoc}`, 'success');
                    
                    setTimeout(() => {
                        loadRegisteredClasses();
                        renderSearchResults();
                    }, 1000);
                }
            } else {
                // Update button with attempt count
                const btn = document.getElementById(`autoRegisterBtn_${idLopHocPhan}`);
                if (btn && status.attemptCount) {
                    btn.innerHTML = `<i class="fas fa-sync-alt fa-spin"></i> SERVER (${status.attemptCount})`;
                }
            }
        } catch (error) {
            console.error('Error polling status:', error);
        }
    }, 1000); // Poll every second
    
    // Store interval for cleanup
    state.autoRegisterIntervals[idLopHocPhan] = pollInterval;
}

// Stop Auto Register (Server-side)
async function stopAutoRegister(idLopHocPhan) {
    if (!state.autoRegisterIntervals[idLopHocPhan]) {
        return;
    }
    
    try {
        // Stop interval on client
        if (typeof state.autoRegisterIntervals[idLopHocPhan] !== 'boolean') {
            clearInterval(state.autoRegisterIntervals[idLopHocPhan]);
        }
        
        // Call server to stop auto-register
        const response = await fetch('http://localhost:3000/api/auto-register/stop', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ idLopHocPhan })
        });
        
        const result = await response.json();
        
        delete state.autoRegisterIntervals[idLopHocPhan];
        
        const btn = document.getElementById(`autoRegisterBtn_${idLopHocPhan}`);
        if (btn) {
            btn.innerHTML = `<i class="fas fa-sync-alt"></i> Tự Động Đăng Ký`;
            btn.classList.remove('btn-warning');
            btn.classList.add('btn-primary');
            btn.onclick = () => {
                // Get class info from search results
                const classInfo = state.searchResults.find(item => item.id === idLopHocPhan);
                if (classInfo) {
                    startAutoRegister(idLopHocPhan, classInfo.maLopHocPhan, classInfo.tenMonHoc);
                }
            };
        }
        
        if (result.success) {
            showToast(`Đã dừng auto-register (${result.attemptCount} lần thử)`, 'warning');
        } else {
            showToast('Đã dừng tự động đăng ký', 'warning');
        }
    } catch (error) {
        console.error('Error stopping auto-register:', error);
        
        // Cleanup anyway
        if (state.autoRegisterIntervals[idLopHocPhan]) {
            if (typeof state.autoRegisterIntervals[idLopHocPhan] !== 'boolean') {
                clearInterval(state.autoRegisterIntervals[idLopHocPhan]);
            }
            delete state.autoRegisterIntervals[idLopHocPhan];
        }
        
        const btn = document.getElementById(`autoRegisterBtn_${idLopHocPhan}`);
        if (btn) {
            btn.innerHTML = `<i class="fas fa-sync-alt"></i> Tự Động Đăng Ký`;
            btn.classList.remove('btn-warning');
            btn.classList.add('btn-primary');
        }
        
        showToast('Đã dừng tự động đăng ký', 'warning');
    }
}

// Close Modal
function closeModal() {
    document.getElementById('classModal').classList.add('hidden');
}

// Show Loading
function showLoading(show) {
    const loading = document.getElementById('loadingIndicator');
    if (show) {
        loading.classList.remove('hidden');
    } else {
        loading.classList.add('hidden');
    }
}

// Show Toast
function showToast(message, type = 'success') {
    const toast = document.getElementById('toast');
    const toastMessage = toast.querySelector('.toast-message');
    const toastIcon = toast.querySelector('.toast-icon');
    
    toast.className = `toast ${type}`;
    toastMessage.textContent = message;
    
    const icons = {
        success: 'fas fa-check-circle',
        error: 'fas fa-exclamation-circle',
        warning: 'fas fa-exclamation-triangle'
    };
    
    toastIcon.className = `toast-icon ${icons[type] || icons.success}`;
    toast.classList.remove('hidden');
    
    setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

// Helper Functions
function formatCurrency(amount) {
    if (!amount) return 'N/A';
    return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND'
    }).format(amount);
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    return date.toLocaleString('vi-VN');
}

function formatLabel(key) {
    const labels = {
        'id': 'ID',
        'maLopHocPhan': 'Mã lớp học phần',
        'tenMonHoc': 'Tên môn học',
        'soTinChi': 'Số tín chỉ',
        'mucHocPhi': 'Mức học phí',
        'ngayHetHanNopHP': 'Ngày hết hạn nộp học phí',
        'daDongHocPhi': 'Đã đóng học phí',
        'tenTrangThaiDangKy': 'Trạng thái đăng ký',
        'ngayDangKy': 'Ngày đăng ký',
        'tenTrangThaiLopHocPhan': 'Trạng thái lớp học phần',
        'isAllowCancel': 'Cho phép hủy'
    };
    return labels[key] || key;
}

function getStatusBadgeClass(status) {
    if (status.includes('Đăng ký mới')) return 'badge-success';
    if (status.includes('Hủy')) return 'badge-danger';
    if (status.includes('Chờ')) return 'badge-warning';
    return 'badge-info';
}
// ==================== BATCH REGISTER FUNCTIONS ====================

// Load subjects for batch registration
async function loadBatchSubjects() {
    if (!state.currentDot) {
        showToast('Vui lòng chọn đợt đăng ký trước', 'warning');
        return;
    }
    
    try {
        const data = await apiCall(`/getHocPhanHocMoi?idDot=${state.currentDot}`);
        
        if (data.success && data.body) {
            state.batchSubjects = data.body;
            console.log('Batch subjects loaded:', state.batchSubjects.length, 'items');
            console.log('Sample item:', state.batchSubjects[0]);
            renderBatchSubjects();
            showToast('Đã tải danh sách môn học', 'success');
        } else {
            showToast('Không thể tải danh sách môn học', 'error');
        }
    } catch (error) {
        console.error('Error loading batch subjects:', error);
        showToast('Lỗi khi tải danh sách môn học', 'error');
    }
}

// Render subjects list
function renderBatchSubjects() {
    const container = document.getElementById('batchSubjectsList');
    
    if (!state.batchSubjects || state.batchSubjects.length === 0) {
        container.innerHTML = `
            <div class="empty-state">
                <i class="fas fa-book" style="font-size: 48px; color: var(--text-secondary);"></i>
                <p>Không có môn học nào</p>
                <p style="font-size: 14px; color: var(--text-secondary);">Vui lòng chọn đợt và tải lại</p>
            </div>
        `;
        return;
    }
    
    console.log('Rendering', state.batchSubjects.length, 'subjects');
    
    let html = '';
    state.batchSubjects.forEach(subject => {
        const maHocPhan = subject.maHocPhan;
        const classes = state.batchClassesCache.get(maHocPhan) || [];
        const hasSelectedClasses = classes.some(cls => state.batchSelectedClasses.has(cls.id));
        const isExpanded = classes.length > 0;
        
        html += `
            <div class="batch-subject-item ${hasSelectedClasses ? 'selected' : ''} ${isExpanded ? 'expanded' : ''}" data-ma-hoc-phan="${maHocPhan}">
                <div class="batch-subject-header" onclick="toggleBatchSubject('${maHocPhan}')">
                    <input type="checkbox" 
                           class="batch-subject-checkbox" 
                           onclick="event.stopPropagation(); toggleSelectAllClasses('${maHocPhan}')"
                           ${hasSelectedClasses ? 'checked' : ''}
                           ${classes.length === 0 ? 'disabled' : ''}>
                    <div class="batch-subject-info">
                        <div class="batch-subject-name">${subject.tenHocPhan || 'Chưa có tên'}</div>
                        <div class="batch-subject-code">
                            Mã HP: ${subject.maHocPhan} | ${subject.soTinChi || 'N/A'} tín chỉ
                            ${classes.length > 0 ? ` | ${classes.length} lớp` : ''}
                        </div>
                    </div>
                    <i class="fas fa-chevron-down batch-expand-icon"></i>
                </div>
                <div class="batch-classes-container">
                    ${classes.length > 0 ? classes.map(cls => renderBatchClass(cls)).join('') : '<div style="padding: 16px; text-align: center; color: var(--text-secondary);"><i class="fas fa-spinner fa-spin"></i> Đang tải...</div>'}
                </div>
            </div>
        `;
    });
    
    container.innerHTML = html;
    updateBatchSelectedCount();
}

// Render single class
function renderBatchClass(cls) {
    const isSelected = state.batchSelectedClasses.has(cls.id);
    const isRegistered = state.registeredClasses.some(r => r.id === cls.id);
    const isRunning = state.autoRegisterIntervals[cls.id];
    
    let statusHtml = '';
    if (isRegistered) {
        statusHtml = '<span class="batch-class-status success"><i class="fas fa-check-circle"></i> Đã đăng ký</span>';
    } else if (isRunning) {
        statusHtml = '<span class="batch-class-status running"><i class="fas fa-spinner fa-spin"></i> Đang chạy...</span>';
    }
    
    return `
        <div class="batch-class-item" data-class-id="${cls.id}">
            <input type="checkbox" 
                   class="batch-class-checkbox" 
                   ${isSelected ? 'checked' : ''}
                   ${isRegistered ? 'disabled' : ''}
                   onchange="toggleSelectClass(${cls.id}, '${cls.maLopHocPhan}', '${cls.tenMonHoc}')">
            <div class="batch-class-info">
                <div class="batch-class-code">${cls.maLopHocPhan}</div>
                <div class="batch-class-detail">Sĩ số: ${cls.siSoDaDangKy || 0}/${cls.siSoToiDa || 'N/A'}</div>
                <div class="batch-class-detail">Còn lại: ${cls.siSoConLai >= 0 ? cls.siSoConLai : 'N/A'}</div>
                ${statusHtml}
            </div>
        </div>
    `;
}

// Toggle expand/collapse subject
async function toggleBatchSubject(maHocPhan) {
    const item = document.querySelector(`[data-ma-hoc-phan="${maHocPhan}"]`);
    if (!item) return;
    
    const isExpanded = item.classList.contains('expanded');
    
    if (!isExpanded) {
        // Load classes if not cached
        if (!state.batchClassesCache.has(maHocPhan)) {
            console.log('Loading classes for', maHocPhan);
            item.classList.add('expanded');
            
            try {
                const data = await apiCall(`/getLopHocPhanChoDangKy?idDot=${state.currentDot}&maHocPhan=${maHocPhan}&isLocTrung=false&isLocTrungWithoutElearning=false`);
                
                if (data.success && data.body) {
                    console.log('Loaded', data.body.length, 'classes for', maHocPhan);
                    state.batchClassesCache.set(maHocPhan, data.body);
                    renderBatchSubjects();
                } else {
                    showToast('Không thể tải danh sách lớp', 'error');
                    item.classList.remove('expanded');
                }
            } catch (error) {
                console.error('Error loading classes:', error);
                showToast('Lỗi khi tải danh sách lớp', 'error');
                item.classList.remove('expanded');
            }
        } else {
            item.classList.add('expanded');
        }
    } else {
        item.classList.remove('expanded');
    }
}

// Toggle select all classes in a subject
function toggleSelectAllClasses(maHocPhan) {
    const classes = state.batchClassesCache.get(maHocPhan) || [];
    if (classes.length === 0) return;
    
    const checkbox = document.querySelector(`[data-ma-hoc-phan="${maHocPhan}"] .batch-subject-checkbox`);
    const shouldSelect = checkbox.checked;
    
    classes.forEach(cls => {
        // Skip if already registered
        if (state.registeredClasses.some(r => r.id === cls.id)) return;
        
        if (shouldSelect) {
            state.batchSelectedClasses.set(cls.id, {
                id: cls.id,
                maLopHocPhan: cls.maLopHocPhan,
                tenMonHoc: cls.tenMonHoc || cls.tenHocPhan, // Try both field names
                maHocPhan: cls.maHocPhan
            });
        } else {
            state.batchSelectedClasses.delete(cls.id);
        }
    });
    
    renderBatchSubjects();
}

// Toggle select single class
function toggleSelectClass(idLopHocPhan, maLopHocPhan, tenMonHoc) {
    // Find class in cache
    let cls = null;
    for (const [maHocPhan, classes] of state.batchClassesCache.entries()) {
        cls = classes.find(c => c.id === idLopHocPhan);
        if (cls) break;
    }
    
    if (!cls) return;
    
    if (state.batchSelectedClasses.has(idLopHocPhan)) {
        state.batchSelectedClasses.delete(idLopHocPhan);
    } else {
        state.batchSelectedClasses.set(idLopHocPhan, {
            id: cls.id,
            maLopHocPhan: cls.maLopHocPhan,
            tenMonHoc: cls.tenMonHoc || cls.tenHocPhan || tenMonHoc,
            maHocPhan: cls.maHocPhan
        });
    }
    
    updateBatchSelectedCount();
    updateSubjectCheckbox(cls.maHocPhan);
}

// Update subject checkbox based on selected classes
function updateSubjectCheckbox(maHocPhan) {
    const classes = state.batchClassesCache.get(maHocPhan) || [];
    const selectedCount = classes.filter(cls => state.batchSelectedClasses.has(cls.id)).length;
    const checkbox = document.querySelector(`[data-ma-hoc-phan="${maHocPhan}"] .batch-subject-checkbox`);
    const item = document.querySelector(`[data-ma-hoc-phan="${maHocPhan}"]`);
    
    if (checkbox) {
        checkbox.checked = selectedCount > 0;
        checkbox.indeterminate = selectedCount > 0 && selectedCount < classes.length;
    }
    
    if (item) {
        item.classList.toggle('selected', selectedCount > 0);
    }
}

// Update selected count
function updateBatchSelectedCount() {
    const count = state.batchSelectedClasses.size;
    document.getElementById('batchSelectedCount').textContent = count;
    document.getElementById('startBatchRegisterBtn').disabled = count === 0 || state.batchAutoRegisterRunning;
}

// Start batch auto-register
async function startBatchRegister() {
    if (state.batchSelectedClasses.size === 0) {
        showToast('Vui lòng chọn ít nhất một lớp', 'warning');
        return;
    }
    
    if (!confirm(`Bắt đầu tự động đăng ký ${state.batchSelectedClasses.size} lớp?\n\nServer sẽ tự động đăng ký từng lớp cho đến khi thành công.`)) {
        return;
    }
    
    state.batchAutoRegisterRunning = true;
    document.getElementById('startBatchRegisterBtn').style.display = 'none';
    document.getElementById('stopBatchRegisterBtn').style.display = 'inline-flex';
    
    // Start auto-register for each selected class
    for (const [idLopHocPhan, classInfo] of state.batchSelectedClasses.entries()) {
        await startAutoRegister(idLopHocPhan, classInfo.maLopHocPhan, classInfo.tenMonHoc);
        // Small delay to avoid overwhelming server
        await new Promise(resolve => setTimeout(resolve, 100));
    }
    
    showToast(`Đã bắt đầu auto-register cho ${state.batchSelectedClasses.size} lớp!`, 'success');
    
    // Poll status for all classes
    startBatchStatusPolling();
}

// Stop all batch auto-register
async function stopBatchRegister() {
    if (!confirm('Dừng tất cả auto-register đang chạy?')) {
        return;
    }
    
    // Stop all running auto-registers
    for (const idLopHocPhan of state.batchSelectedClasses.keys()) {
        if (state.autoRegisterIntervals[idLopHocPhan]) {
            await stopAutoRegister(idLopHocPhan);
        }
    }
    
    state.batchAutoRegisterRunning = false;
    document.getElementById('startBatchRegisterBtn').style.display = 'inline-flex';
    document.getElementById('stopBatchRegisterBtn').style.display = 'none';
    
    showToast('Đã dừng tất cả auto-register', 'warning');
}

// Poll status for batch registration
function startBatchStatusPolling() {
    const pollInterval = setInterval(async () => {
        let anyRunning = false;
        let allSuccess = true;
        
        // Check each selected class
        for (const [idLopHocPhan, classInfo] of state.batchSelectedClasses.entries()) {
            try {
                const response = await fetch(`http://localhost:3000/api/auto-register/status/${idLopHocPhan}`);
                const status = await response.json();
                
                if (status.running) {
                    anyRunning = true;
                    allSuccess = false;
                } else if (status.status === 'success' || status.status === 'already_registered') {
                    // Remove from selected list
                    state.batchSelectedClasses.delete(idLopHocPhan);
                } else {
                    allSuccess = false;
                }
            } catch (error) {
                console.error('Error polling status:', error);
            }
        }
        
        // Re-render to show updated status
        renderBatchSubjects();
        
        // If nothing is running anymore, stop polling
        if (!anyRunning) {
            clearInterval(pollInterval);
            state.batchAutoRegisterRunning = false;
            document.getElementById('startBatchRegisterBtn').style.display = 'inline-flex';
            document.getElementById('stopBatchRegisterBtn').style.display = 'none';
            
            if (state.batchSelectedClasses.size === 0) {
                showToast('🎉 Đã đăng ký thành công tất cả các lớp!', 'success');
                // Reload registered classes
                setTimeout(() => loadRegisteredClasses(), 1000);
            } else {
                showToast('Đã hoàn thành. Một số lớp chưa đăng ký được.', 'warning');
            }
        }
    }, 2000); // Poll every 2 seconds
}