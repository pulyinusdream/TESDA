/**
 * TESDA-ALBAY ITSM - Dual API Configuration
 *
 * ITSM_API_URL:
 *   Login, dashboard, tickets, repair requests and maintenance records.
 *
 * AIMS_API_URL:
 *   Main NEXUS/AIMS PPE and semi-expendable inventory backend.
 */
const CONFIG = Object.freeze({
    ITSM_API_URL: "/api/itsm",

    // Compatibility alias used by the existing login page, api.js,
    // maintenanceCloud.js and actions.js.
    API_URL: "/api/itsm",

    AIMS_API_URL: "",

    APP_NAME: "TESDA-ALBAY ITSM",
    VERSION: "2.1.1-SUPABASE"

    
});

// Do not declare currentUser here.
// authAdmin.js and authUser.js own window.currentUser.
