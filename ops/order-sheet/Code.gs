/**
 * Lahza order intake into "Beyond Style Master Data".
 * Bind this script to that sheet while signed in as info@beyondstyle.ae
 * (the README's approved write connection).
 *
 * It follows the master sheet's README rules:
 *  - Privacy: the "Lahza Orders" tab carries no names, phones or addresses.
 *    Contact and delivery details go only to the Customers tab, linked by a
 *    customer id (LC-NNN). The gift message stays on the order because the
 *    workshop prints it (approved by Ahmed, 20 Dec 2026).
 *  - Every write adds one line to Change Log.
 *  - Nothing outside this sheet is changed; no price, stock or listing is touched.
 *
 * Script properties (Project Settings > Script properties):
 *   SECRET          long random string, same value as LAHZA_SHEET_SECRET on Vercel
 *   PHOTO_FOLDER_ID ID of a private Drive folder for Lahza print photos
 *
 * Deploy: Deploy > New deployment > Web app; Execute as: Me; Who has access: Anyone.
 * The SECRET check keeps strangers out; never share it or the folder.
 */

var TZ = 'Asia/Dubai';
var WHO = 'Lahza website intake (Apps Script)';
var ORDERS = 'Lahza Orders';
var ORDER_HEADERS = [
  'Received at (Dubai)', 'Order ID', 'Customer id', 'Status', 'Approved by', 'Package', 'Qty',
  'Subtotal AED', 'Delivery fee AED', 'Total AED (VAT incl.)', 'Payment method', 'Payment status',
  'Delivery emirate', 'Delivery date', 'Delivery slot', 'Leave at door', 'Gift message',
  'Photo link', 'Photo check', 'Photo size', 'Photo issues', 'Language', 'Source', 'Order created at (UTC)'
];
var STATUSES = ['Pending review', 'Approved', 'Rejected', 'In production', 'Out for delivery', 'Delivered', 'Cancelled'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var req = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    if (!req || !props.getProperty('SECRET') || req.secret !== props.getProperty('SECRET')) return out_({ ok: false, error: 'auth' });
    var o = req.order;

    lock.waitLock(20000);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var orders = ordersSheet_(ss);
    if (findRow_(orders, 2, o.ref)) return out_({ ok: true, duplicate: true }); // retried submission

    var photoUrl = savePhoto_(o, props.getProperty('PHOTO_FOLDER_ID'));
    var cust = upsertCustomer_(ss, o);
    var now = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm');

    orders.appendRow([
      now, o.ref, cust.id, 'Pending review', '', o.packageName, 1,
      o.subtotal, o.deliveryFee, o.total, o.mode === 'link' ? 'Payment link' : 'Cash on delivery', 'Unpaid',
      o.emirate, o.date, o.slot, o.leaveAtDoor ? 'Yes' : 'No', o.giftMessage,
      photoUrl, o.photoCheck.verdict, o.photoCheck.width + 'x' + o.photoCheck.height,
      (o.photoCheck.issues || []).join(', '), o.lang, 'Lahza website', o.createdAt
    ]);

    ss.getSheetByName('Change Log').appendRow([
      now, WHO,
      ORDERS + ': added ' + o.ref + ' (Pending review, ' + o.packageName + ', AED ' + o.total + '). Customers: ' +
        (cust.created ? 'added ' : 'updated ') + cust.id + '. Photo saved to the Lahza photo folder. No price, stock or listing changed.',
      'Lahza website order form via /api/order'
    ]);
    return out_({ ok: true });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: 'server' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

/** Customers tab: match by phone digits; otherwise add an LC-NNN row. Contact data lives only here. */
function upsertCustomer_(ss, o) {
  var sh = ss.getSheetByName('Customers');
  var today = Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm:ss');
  var delivery = o.ref + ': deliver to ' + [o.area, o.emirate].filter(String).join(', ') +
    (o.recipientName ? '; recipient ' + o.recipientName : '');
  var digits = digits_(o.deliverPhone);
  var last = sh.getLastRow();
  var data = last > 1 ? sh.getRange(2, 1, last - 1, 15).getValues() : [];
  var maxLc = 0;
  for (var i = 0; i < data.length; i++) {
    var m = /^LC-(\d+)$/.exec(String(data[i][0]));
    if (m) maxLc = Math.max(maxLc, Number(m[1]));
    var phones = [digits_(data[i][4]), digits_(data[i][5])];
    if (digits && phones.some(function (p) { return p && tail_(p) === tail_(digits); })) {
      var row = i + 2;
      sh.getRange(row, 9).setValue(today); // Last purchase date
      sh.getRange(row, 14).setValue([data[i][13], delivery].filter(String).join(' | ')); // Notes
      sh.getRange(row, 15).setValue([data[i][14], o.ref].filter(String).join(', ')); // Matched orders
      return { id: String(data[i][0]), created: false };
    }
  }
  var id = 'LC-' + ('00' + (maxLc + 1)).slice(-3);
  sh.appendRow([id, o.deliverName, '', '', "'" + o.deliverPhone, '', [o.area, o.emirate].filter(String).join(', '),
    today, today, '', '', 'Lahza website', 'UNKNOWN', delivery, o.ref]);
  return { id: id, created: true };
}

function savePhoto_(o, folderId) {
  var m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(o.photo || '');
  if (!m || !folderId) return '';
  var ext = m[1] === 'image/png' ? 'png' : 'jpg';
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], o.ref + '.' + ext);
  return DriveApp.getFolderById(folderId).createFile(blob).getUrl(); // private to folder members
}

function ordersSheet_(ss) {
  var sh = ss.getSheetByName(ORDERS);
  if (sh) return sh;
  sh = ss.insertSheet(ORDERS);
  sh.appendRow(ORDER_HEADERS);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, ORDER_HEADERS.length).setFontWeight('bold');
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
  sh.getRange(2, 4, 999, 1).setDataValidation(rule);
  return sh;
}

function findRow_(sh, col, value) {
  var last = sh.getLastRow();
  if (last < 2) return 0;
  var vals = sh.getRange(2, col, last - 1, 1).getValues();
  for (var i = 0; i < vals.length; i++) if (vals[i][0] === value) return i + 2;
  return 0;
}

function digits_(v) { return String(v || '').replace(/\D/g, ''); }
function tail_(d) { return d.slice(-9); } // 05X / +9715X / 9715X compare on the last 9 digits

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor: creates the Lahza Orders tab, checks properties and folder access, logs it. */
function setup() {
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SECRET')) throw new Error('Set the SECRET script property first.');
  if (!p.getProperty('PHOTO_FOLDER_ID')) throw new Error('Set the PHOTO_FOLDER_ID script property first.');
  DriveApp.getFolderById(p.getProperty('PHOTO_FOLDER_ID'));
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var existed = !!ss.getSheetByName(ORDERS);
  ordersSheet_(ss);
  if (!existed) {
    ss.getSheetByName('Change Log').appendRow([
      Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd HH:mm'), WHO + ' (approved by Ahmed, chat, 20 Dec 2026)',
      'Created tab ' + ORDERS + ' for Lahza website orders. Order rows carry no names, phones or addresses; contact details go to Customers as LC-NNN. No other tab changed.',
      'Lahza website setup'
    ]);
  }
}
