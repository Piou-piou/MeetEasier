module.exports = function (io){
  var isRunning = false;
  
  // Check and update rooms every 60 seconds -----------------------------------
    io.of('/').on('connection', function(socket) {
      if (!isRunning) {
        (function callZimbra(){
          var zimbra = require('./zimbra/rooms.js');

        	zimbra(function(err, result) {
            if (err) console.log(err);

            if (result) {
              // send data to page
              io.of('/').emit('updatedRooms', result);
            }

            io.of('/').emit('controllerDone', 'done');
        	});

          setTimeout(callZimbra, 60000);
        })();
      }

      isRunning = true;
    });
};
