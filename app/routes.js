module.exports = function(app) {
	var path = require('path');

	// api routes ================================================================
	// returns an array of room objects
	app.get('/api/rooms', function(req, res) {

		var zimbra = require('./zimbra/rooms.js');

		zimbra(function(err, rooms) {
			if (err) {
				console.log(err);
				if (err.code === 'account.AUTH_FAILED') {
					res.json({error: 'Oops, there seems to be an issue with the credentials you have supplied.  Make sure you typed them correctly and that this account can log in to Zimbra.'});
				}
				else {
					res.json({error: 'Hmm, there seems to be a weird issue occuring.'});
				}
			}
			else {
				res.json(rooms);
			}
		});
	});

	// returns an array of roomlist objects
	app.get('/api/roomlists', function(req, res) {

		var zimbra = require('./zimbra/roomlists.js');

		zimbra(function(err, roomlists) {
			if (err) {
				console.log(err);
				if (err.code === 'account.AUTH_FAILED') {
					res.json({error: 'Oops, there seems to be an issue with the credentials you have supplied.  Make sure you typed them correctly and that this account can log in to Zimbra.'});
				}
				else {
					res.json({error: 'Hmm, there seems to be a weird issue occuring.'});
				}
			}
			else {
				res.json(roomlists);
			}
		});
	});

	// heartbeat-service to check if server is alive
  app.get('/api/heartbeat', function(req, res) {
    res.json({ status: 'OK' });
  });

	// redirects everything else to our react app
	app.get('*', function(req, res) {
		res.sendFile(path.join(__dirname,'../ui-react/build/','index.html'));
	});

};
