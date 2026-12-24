// minimal Zimbra SOAP client (JSON flavour), no external dependency

var URL = require('url').URL;
var auth = require('../../config/auth.js');

var TIMEOUT = 20000;

// pending or resolved auth token, shared by all requests
var tokenPromise = null;

// send one SOAP request and resolve with the content of its response
function post(name, namespace, body, context) {
  return new Promise(function (resolve, reject) {
    var url = new URL('/service/soap/' + name, auth.zimbra.url);
    var transport = url.protocol === 'http:' ? require('http') : require('https');

    var payload = JSON.stringify({
      Header: {
        context: Object.assign({
          _jsns: 'urn:zimbra',
          format: { type: 'js' },
          nosession: {},
          userAgent: { name: 'MeetEasier' }
        }, context)
      },
      Body: {
        [name]: Object.assign({ _jsns: namespace }, body)
      }
    });

    var req = transport.request({
      hostname: url.hostname,
      port: url.port || undefined,
      path: url.pathname,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload)
      }
    }, function (res) {
      var chunks = [];
      res.on('data', function (chunk) { chunks.push(chunk); });
      res.on('error', reject);
      res.on('end', function () {
        var soapBody;
        try {
          soapBody = JSON.parse(Buffer.concat(chunks).toString('utf8')).Body;
        } catch (e) {
          return reject(new Error('Unexpected response from Zimbra (HTTP ' + res.statusCode + ')'));
        }

        if (soapBody && soapBody[name.replace(/Request$/, 'Response')]) {
          return resolve(soapBody[name.replace(/Request$/, 'Response')]);
        }

        // SOAP faults carry a code such as "account.AUTH_FAILED"
        var fault = (soapBody && soapBody.Fault) || {};
        var err = new Error((fault.Reason && fault.Reason.Text) || 'Unknown Zimbra error');
        err.code = fault.Detail && fault.Detail.Error && fault.Detail.Error.Code;
        reject(err);
      });
    });

    req.setTimeout(TIMEOUT, function () {
      req.destroy(new Error('Zimbra request timed out'));
    });
    req.on('error', reject);
    req.end(payload);
  });
}

function login() {
  if (!tokenPromise) {
    tokenPromise = post('AuthRequest', 'urn:zimbraAccount', {
      account: { by: 'name', _content: auth.zimbra.username },
      password: { _content: auth.zimbra.password }
    }).then(function (response) {
      if (!response.authToken) {
        // e.g. two-factor authentication is enabled on the service account
        var err = new Error('Zimbra did not return an auth token');
        err.code = 'account.AUTH_FAILED';
        throw err;
      }
      return response.authToken[0]._content;
    });
    // do not keep a failed login
    tokenPromise.catch(function () { tokenPromise = null; });
  }
  return tokenPromise;
}

// authenticated request; "mailbox" is the optional address of the account to act on
function request(name, namespace, body, mailbox, isRetry) {
  var currentToken = login();

  return currentToken.then(function (token) {
    var context = { authToken: { _content: token } };
    if (mailbox) {
      context.account = { by: 'name', _content: mailbox };
    }

    return post(name, namespace, body, context).catch(function (err) {
      var isExpired = err.code === 'service.AUTH_EXPIRED' || err.code === 'service.AUTH_REQUIRED';
      if (!isExpired || isRetry) {
        throw err;
      }
      // token no longer valid: log in again (once), unless another request already did
      if (tokenPromise === currentToken) {
        tokenPromise = null;
      }
      return request(name, namespace, body, mailbox, true);
    });
  });
}

// "location" calendar resources of the GAL
function getRooms() {
  return request('SearchCalendarResourcesRequest', 'urn:zimbraAccount', {
    limit: 1000,
    attrs: 'fullName,email,zimbraCalResType,zimbraCalResSite,zimbraCalResBuilding',
    searchFilter: {
      // Zimbra expects a group of conditions here, even for a single one
      conds: { cond: [{ attr: 'zimbraCalResType', op: 'eq', value: 'Location' }] }
    }
  }).then(function (response) {
    return (response.calresource || []).map(function (resource) {
      var attrs = resource._attrs || {};
      var email = first(attrs.email) || resource.name;

      return {
        // Zimbra has no room lists: rooms are grouped by site, or else by building
        Roomlist: first(attrs.zimbraCalResSite) || first(attrs.zimbraCalResBuilding) || 'Rooms',
        Name: first(attrs.fullName) || email.split('@')[0],
        Email: email
      };
    });
  });
}

// appointments of a room between two timestamps, recurrences expanded
function getAppointments(email, start, end) {
  return request('GetApptSummariesRequest', 'urn:zimbraMail', {
    s: start,
    e: end,
    l: '10' // id of the default "Calendar" folder
  }, email).then(function (response) {
    var instances = [];
    (response.appt || []).forEach(function (appt) {
      (appt.inst || []).forEach(function (inst) {
        // an instance only carries the values that differ from its appointment
        instances.push(Object.assign({}, appt, inst));
      });
    });
    return instances;
  });
}

// attributes with several values are returned as arrays
function first(value) {
  return Array.isArray(value) ? value[0] : value;
}

module.exports = { getRooms: getRooms, getAppointments: getAppointments };
