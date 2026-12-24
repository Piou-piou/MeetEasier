// expose our config directly to our application using module.exports
module.exports = {
  // this user MUST have read access to the calendar of all the room accounts
  'zimbra' : {
    'username'  : process.env.ZIMBRA_USERNAME || 'SVCACCT_EMAIL@DOMAIN.COM',
    'password'  : process.env.ZIMBRA_PASSWORD || 'PASSWORD',
    'url'       : process.env.ZIMBRA_URL || 'https://ZIMBRA_HOST'
  }
};
