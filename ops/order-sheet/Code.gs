/**
 * Lahza order intake: bind this script to the master Google Sheet.
 * Receives orders from the website's /api/order function, saves the print
 * photo to a private Drive folder, and appends one row per order.
 *
 * Script properties (Project Settings > Script properties):
 *   SECRET          long random string, same as LAHZA_SHEET_SECRET on Vercel
 *   PHOTO_FOLDER_ID ID of a private Drive folder for order photos
 *
 * Deploy: Deploy > New deployment > Web app
 *   Execute as: Me      Who has access: Anyone
 * The secret check below is what keeps strangers out, so never share it.
 */

var SHEET_NAME = 'Orders';
var HEADERS = [
  'Received at', 'Ref', 'Status', 'Approved by', 'Package', 'Total (AED, VAT incl.)', 'Subtotal', 'Delivery fee',
  'Payment', 'Customer name', 'Customer phone', 'Emirate', 'Area', 'Delivery date', 'Slot', 'Leave at door',
  'Recipient', 'Gift message', 'Photo link', 'Photo check', 'Photo size', 'Photo issues', 'Language', 'Order created at'
];
var STATUSES = ['Pending review', 'Approved', 'Rejected', 'In production', 'Out for delivery', 'Delivered', 'Cancelled'];

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var req = JSON.parse(e.postData.contents);
    var props = PropertiesService.getScriptProperties();
    if (!req || req.secret !== props.getProperty('SECRET')) return out_({ ok: false, error: 'auth' });
    var o = req.order;

    lock.waitLock(20000);
    var sheet = sheet_();
    // Idempotent: a retried submission with the same ref is not added twice.
    var refs = sheet.getLastRow() > 1 ? sheet.getRange(2, 2, sheet.getLastRow() - 1, 1).getValues() : [];
    for (var i = 0; i < refs.length; i++) if (refs[i][0] === o.ref) return out_({ ok: true, duplicate: true });

    var photoUrl = savePhoto_(o, props.getProperty('PHOTO_FOLDER_ID'));
    sheet.appendRow([
      new Date(), o.ref, 'Pending review', '', o.packageName, o.total, o.subtotal, o.deliveryFee,
      o.mode === 'link' ? 'Payment link' : 'Pay on delivery',
      o.deliverName, "'" + o.deliverPhone, o.emirate, o.area, o.date, o.slot, o.leaveAtDoor ? 'Yes' : 'No',
      o.recipientName, o.giftMessage, photoUrl, o.photoCheck.verdict,
      o.photoCheck.width + 'x' + o.photoCheck.height, (o.photoCheck.issues || []).join(', '), o.lang, o.createdAt
    ]);
    return out_({ ok: true });
  } catch (err) {
    console.error(err);
    return out_({ ok: false, error: 'server' });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function savePhoto_(o, folderId) {
  var m = /^data:(image\/(?:jpeg|png));base64,(.+)$/.exec(o.photo || '');
  if (!m) return '';
  var ext = m[1] === 'image/png' ? 'png' : 'jpg';
  var blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], o.ref + '.' + ext);
  var folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.getRootFolder();
  return folder.createFile(blob).getUrl(); // private: only people with folder access can open it
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sheet = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(HEADERS);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold');
    var rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).build();
    sheet.getRange(2, 3, 1000, 1).setDataValidation(rule);
  }
  return sheet;
}

function out_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Run once from the editor to create the Orders tab and check permissions. */
function setup() {
  sheet_();
  var p = PropertiesService.getScriptProperties();
  if (!p.getProperty('SECRET')) throw new Error('Set the SECRET script property first.');
  if (p.getProperty('PHOTO_FOLDER_ID')) DriveApp.getFolderById(p.getProperty('PHOTO_FOLDER_ID'));
}
