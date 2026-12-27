// Device-local arrangement is intentionally not broadcast through member preferences.
import {validateLayout,DEFAULT_LAYOUT} from './preferences.js';
export const SIMPLE_LAYOUT=[{id:'briefing',size:'large'},{id:'totals',size:'large'},{id:'todayDeliveries',size:'medium'},{id:'upcomingPayments',size:'medium'},{id:'upcomingOrders',size:'medium'},{id:'rateTracker',size:'medium'},{id:'activity',size:'medium'},{id:'stock',size:'medium'}];
export const DASHBOARD_PRESETS={simple:SIMPLE_LAYOUT,full:DEFAULT_LAYOUT,eod:[{id:'totals',size:'large'},{id:'chart',size:'large'},{id:'activity',size:'medium'}]};
export function dashboardKey({url='local',shop='local',device,member}){if(!device||!member)throw Error('Device and member required');return JSON.stringify([url,shop,device,member]);}
export function deviceLayout(settings,scope,fallback){
 const key=dashboardKey(scope),saved=settings.deviceDashboards?.[key];
 if(saved){try{return validateLayout(saved.layout);}catch{/* Preserve invalid saved data; never overwrite silently. */}}
 try{return validateLayout(fallback||SIMPLE_LAYOUT);}catch{return structuredClone(SIMPLE_LAYOUT);}
}
export function saveDeviceLayout(settings,scope,layout){const valid=validateLayout(layout),key=dashboardKey(scope);settings.deviceDashboards??={};settings.deviceDashboards[key]={layout:valid,updatedAt:new Date().toISOString()};return valid;}
