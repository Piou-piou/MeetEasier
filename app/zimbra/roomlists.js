module.exports = function (callback) {

  var zimbra = require('./client.js');
  var blacklist = require('../../config/room-blacklist.js');

  // return sorted array of unique room list names
  zimbra.getRooms().then(function (rooms) {
    var names = rooms
      .filter((room) => !blacklist.roomEmails.includes(room.Email))
      .map((room) => room.Roomlist);

    return Array.from(new Set(names)).sort();
  }).then((roomLists) => callback(null, roomLists), (err) => callback(err, null));

};
