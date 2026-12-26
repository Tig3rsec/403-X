// background.js

chrome.runtime.onInstalled.addListener(() => {
  console.log("403-Unlocker Extension Installed.");
});

// Keep the service worker alive
chrome.runtime.onStartup.addListener(() => {
  console.log("403-Unlocker Extension Started.");
});

// Message listener to handle requests from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  console.log('Background received message:', request);
  
  if (request.action === 'makeRequest') {
    // Handle async request
    handleMakeRequest(request, sendResponse);
    return true; // Keep message channel open for async response
  }
  
  if (request.action === 'ping') {
    sendResponse({status: 'alive'});
    return true;
  }

  if (request.action === 'sendToBurp') {
    handleSendToBurp(request, sendResponse);
    return true; // Keep message channel open for async response
  }
});

// Replays one exact request through the configured Burp listener.
//
// Browser fetch() has no per-request proxy option, so this temporarily
// points the browser's proxy settings at the Burp host:port via
// chrome.proxy, fires the single replay request (which the network stack
// now routes through Burp), then restores whatever proxy configuration
// was in place before. This only changes the proxy for the brief window
// around the replay, not for ordinary browsing.
async function handleSendToBurp(request, sendResponse) {
  const { url, method, headers, burpHost, burpPort } = request;
  const port = parseInt(burpPort, 10);

  if (!chrome.proxy || !chrome.proxy.settings) {
    sendResponse({ ok: false, error: 'chrome.proxy API unavailable (check "proxy" permission in manifest.json)' });
    return;
  }

  let previousConfig = null;

  try {
    previousConfig = await new Promise((resolve) => {
      chrome.proxy.settings.get({ incognito: false }, (config) => resolve(config));
    });

    await setBurpProxy(burpHost, port);

    // Small delay so the new proxy config is applied before we fire the request.
    await new Promise((resolve) => setTimeout(resolve, 150));

    const replay = await makeHttpRequest(url, method || 'GET', headers || {});

    sendResponse({
      ok: true,
      forwardedStatus: replay.status,
      burpTarget: `${burpHost}:${port}`
    });
  } catch (error) {
    console.error('sendToBurp failed:', error);
    sendResponse({ ok: false, error: error.message });
  } finally {
    // Always restore the user's prior proxy configuration, even on error.
    try {
      if (previousConfig && previousConfig.levelOfControl === 'controlled_by_this_extension') {
        await new Promise((resolve) => chrome.proxy.settings.set({ value: previousConfig.value, scope: 'regular' }, resolve));
      } else {
        await new Promise((resolve) => chrome.proxy.settings.clear({ scope: 'regular' }, resolve));
      }
    } catch (restoreError) {
      console.error('Failed to restore proxy settings after Burp forward:', restoreError);
    }
  }
}

function setBurpProxy(host, port) {
  return new Promise((resolve, reject) => {
    chrome.proxy.settings.set(
      {
        value: {
          mode: 'fixed_servers',
          rules: {
            singleProxy: { scheme: 'http', host, port },
            bypassList: []
          }
        },
        scope: 'regular'
      },
      () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      }
    );
  });
}

async function handleMakeRequest(request, sendResponse) {
  try {
    console.log(`Making request to: ${request.url}`);
    const response = await makeHttpRequest(request.url, request.method, request.headers);
    sendResponse(response);
  } catch (error) {
    console.error('Request failed:', error);
    sendResponse({
      status: 0,
      statusText: 'Connection Error',
      error: error.message,
      headers: {},
      ok: false
    });
  }
}

// Function to make HTTP requests
async function makeHttpRequest(url, method = 'GET', headers = {}) {
  try {
    const fetchOptions = {
      method: method,
      headers: {
        'Accept': '*/*',
        'Accept-Language': 'en-US,en;q=0.9',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
        ...headers
      },
      redirect: 'manual', // Don't follow redirects automatically
      mode: 'cors'
    };

    // Add body for POST/PUT requests
    if (['POST', 'PUT', 'PATCH'].includes(method.toUpperCase()) && !headers['Content-Type']) {
      fetchOptions.headers['Content-Type'] = 'application/x-www-form-urlencoded';
      fetchOptions.body = '';
    }

    console.log(`Making request to: ${url} with method: ${method}`);
    console.log('Headers:', fetchOptions.headers);

    const response = await fetch(url, fetchOptions);
    
    // Extract response headers
    const responseHeaders = {};
    for (const [key, value] of response.headers.entries()) {
      responseHeaders[key] = value;
    }

    // Get response text (but limit size to prevent memory issues)
    let responseText = '';
    try {
      const text = await response.text();
      responseText = text.length > 10000 ? text.substring(0, 10000) + '...[truncated]' : text;
    } catch (e) {
      responseText = '[Could not read response body]';
    }

    const result = {
      status: response.status,
      statusText: response.statusText,
      headers: responseHeaders,
      url: response.url,
      redirected: response.redirected,
      type: response.type,
      ok: response.ok,
      bodyPreview: responseText.substring(0, 500), // First 500 chars for preview
      contentLength: responseText.length
    };

    console.log(`Response: ${result.status} ${result.statusText}`);
    return result;

  } catch (error) {
    console.error('Request failed:', error);
    
    // Handle specific error types
    let errorMessage = error.message;
    let status = 0;
    
    if (error.name === 'TypeError' && error.message.includes('Failed to fetch')) {
      errorMessage = 'Network error or CORS blocked';
      status = 0;
    } else if (error.name === 'AbortError') {
      errorMessage = 'Request timeout';
      status = 408;
    }

    return {
      status: status,
      statusText: errorMessage,
      error: errorMessage,
      headers: {},
      url: url,
      redirected: false,
      type: 'error',
      ok: false
    };
  }
}

// Enhanced header manipulation for bypass techniques
chrome.webRequest.onBeforeSendHeaders.addListener(
  function (details) {
    // Store original headers for analysis
    console.log('Intercepted request to:', details.url);
    console.log('Original headers:', details.requestHeaders);
    
    // Allow header modifications to pass through
    return { requestHeaders: details.requestHeaders };
  },
  { urls: ["<all_urls>"] },
  ["blocking", "requestHeaders"]
);

// Monitor responses for analysis
chrome.webRequest.onHeadersReceived.addListener(
  function (details) {
    // Log response headers for debugging
    if (details.statusCode === 200 || details.statusCode >= 300) {
      console.log(`Response from ${details.url}: ${details.statusCode}`);
      console.log('Response headers:', details.responseHeaders);
    }
    
    return { responseHeaders: details.responseHeaders };
  },
  { urls: ["<all_urls>"] },
  ["blocking", "responseHeaders"]
);

// Handle tab updates to get current URL
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url) {
    console.log('Tab updated:', tab.url);
  }
});

// Utility function to analyze response for bypass detection
function analyzeResponse(response) {
  const indicators = {
    isSuccessful: false,
    bypassType: '',
    confidence: 0,
    details: []
  };

  // Check status code
  if (response.status === 200) {
    indicators.isSuccessful = true;
    indicators.bypassType = 'Status Code';
    indicators.confidence = 100;
    indicators.details.push('Received 200 OK status');
  } else if (response.status >= 300 && response.status < 400) {
    indicators.isSuccessful = true;
    indicators.bypassType = 'Redirect';
    indicators.confidence = 80;
    indicators.details.push(`Received ${response.status} redirect`);
  }

  // Check response headers for bypass indicators
  const suspiciousHeaders = [
    'x-cache', 'x-served-by', 'x-frame-options', 'content-security-policy',
    'set-cookie', 'authorization', 'www-authenticate'
  ];

  Object.keys(response.headers || {}).forEach(header => {
    if (suspiciousHeaders.some(sh => header.toLowerCase().includes(sh))) {
      indicators.details.push(`Found header: ${header}`);
      if (!indicators.isSuccessful) {
        indicators.confidence += 20;
      }
    }
  });

  // Check response body for common success indicators
  const bodyPreview = response.bodyPreview || '';
  const successIndicators = [
    'welcome', 'dashboard', 'admin', 'management', 'control panel',
    'login successful', 'authenticated', 'authorized'
  ];

  successIndicators.forEach(indicator => {
    if (bodyPreview.toLowerCase().includes(indicator)) {
      indicators.details.push(`Found keyword: ${indicator}`);
      indicators.confidence += 15;
    }
  });

  // Check for common error pages (negative indicators)
  const errorIndicators = [
    'access denied', 'forbidden', 'unauthorized', '403 forbidden',
    'not found', '404', 'error 403', 'permission denied'
  ];

  errorIndicators.forEach(indicator => {
    if (bodyPreview.toLowerCase().includes(indicator)) {
      indicators.details.push(`Found error keyword: ${indicator}`);
      indicators.confidence -= 30;
      if (indicators.confidence < 0) indicators.confidence = 0;
    }
  });

  return indicators;
}