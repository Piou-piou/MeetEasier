module.exports = function (callback) {

  // modules -------------------------------------------------------------------
  var zimbra = require('./client.js');
  var blacklist = require('../../config/room-blacklist.js');

  // settings ------------------------------------------------------------------
  var RANGE = 240 * 60 * 60 * 1000; // look 10 days ahead
  var MAX_APPOINTMENTS = 6;
  var CONCURRENCY = 5; // stay below the request rate limit (DoSFilter) of Zimbra

  // convert Zimbra instances to the format expected by the front end
  var formatAppointments = function (instances, now) {
    return instances
      // skip cancelled, declined and "free" appointments: they do not occupy the room
      .filter((inst) => inst.status !== 'CANC' && inst.ptst !== 'DE' && inst.fba !== 'F')
      .map(function (inst) {
        var isPrivate = !!inst.class && inst.class !== 'PUB';
        var organizer = inst.or || {};
        // the duration is called "d" or "dur" depending on the Zimbra request
        var duration = inst.d !== undefined ? inst.d : inst.dur;

        return {
          "Subject" : isPrivate ? 'Private' : (inst.name || ''),
          "Organizer" : organizer.d || organizer.a || '',
          "Start" : inst.s,
          "End" : inst.s + (duration || 0),
          "Private" : isPrivate
        };
      })
      .filter((appt) => appt.End > now)
      .sort((a, b) => a.Start - b.Start)
      .slice(0, MAX_APPOINTMENTS);
  };

  var fillRoomData = function (room) {
    var now = Date.now();

    room.RoomAlias = room.Name.toLowerCase().replace(/\s+/g, "-");
    room.Appointments = [];

    return zimbra.getAppointments(room.Email, now, now + RANGE).then(function (instances) {
      room.Appointments = formatAppointments(instances, now);
      room.Busy = room.Appointments.length > 0 && room.Appointments[0].Start <= now;
    }).catch(function (err) {
      // one failing room must not hide the others
      room.ErrorMessage = err.message;
    });
  };

  // fill all rooms, a few at a time
  var fillRooms = function (rooms) {
    var queue = rooms.slice();
    var next = () => queue.length ? fillRoomData(queue.shift()).then(next) : undefined;

    return Promise.all(Array.from({ length: CONCURRENCY }, next)).then(() => rooms);
  };

  zimbra.getRooms()
    .then((rooms) => rooms.filter((room) => !blacklist.roomEmails.includes(room.Email)))
    .then(fillRooms)
    .then((rooms) => rooms.sort((a, b) => a.Name.toLowerCase().localeCompare(b.Name.toLowerCase())))
    .then((rooms) => callback(null, rooms), (err) => callback(err, null));
};
