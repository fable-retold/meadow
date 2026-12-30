/**
* Unit tests for the Meadow "MySQL" Provider
*
* These tests expect a MySQL database.....
*
* @license     MIT
*
* @author      Steven Velozo <steven@velozo.com>
*/

var Chai = require("chai");
var Expect = Chai.expect;
var Assert = Chai.assert;

var libMySQL = require('mysql2');
var libAsyncWaterfall = require('async/waterfall');

var tmpFableSettings = 	(
{
	MySQL:
		{
			// This is queued up for Travis defaults.
			Server: "localhost",
			Port: 33306,
			User: "root",
			Password: "123456789",
			Database: "bookstore",
			ConnectionPoolLimit: 20
		},
	LogStreams:
	[
		{
			level: 'fatal',
			streamtype:'process.stdout',
		},
		{
			level: 'trace',
			path: __dirname+'/../tests.log'
		}
	]
});

var libFable = new (require('fable'))(tmpFableSettings);

var _SQLConnectionPool = false;

libFable.MeadowMySQLConnectionPool = libMySQL.createPool
(
	{
		connectionLimit: libFable.settings.MySQL.ConnectionPoolLimit,
		host: libFable.settings.MySQL.Server,
		port: libFable.settings.MySQL.Port,
		user: libFable.settings.MySQL.User,
		password: libFable.settings.MySQL.Password,
		database: libFable.settings.MySQL.Database,
		namedPlaceholders: true
	}
);


var _AnimalJsonSchema = (
{
	title: "Animal",
	description: "A creature that lives in a meadow.",
	type: "object",
	properties: {
		IDAnimal: {
			description: "The unique identifier for an animal",
			type: "integer"
		},
		Name: {
			description: "The animal's name",
			type: "string"
		},
		Type: {
			description: "The type of the animal",
			type: "string"
		}
	},
	required: ["IDAnimal", "Name", "CreatingIDUser"]
});
var _AnimalSchema = (
[
	{ Column: "IDAnimal",        Type:"AutoIdentity" },
	{ Column: "GUIDAnimal",      Type:"AutoGUID" },
	{ Column: "CreateDate",      Type:"CreateDate" },
	{ Column: "CreatingIDUser",  Type:"CreateIDUser" },
	{ Column: "UpdateDate",        Type:"UpdateDate" },
	{ Column: "UpdatingIDUser", Type:"UpdateIDUser" },
	{ Column: "Deleted",         Type:"Deleted" },
	{ Column: "DeletingIDUser",  Type:"DeleteIDUser" },
	{ Column: "DeleteDate",      Type:"DeleteDate" },
	{ Column: "Metadata",        Type:"JSON" },
	{ Column: "ExtraData",       Type:"JSONProxy", StorageColumn:"ExtraDataJSON" }
]);
var _AnimalDefault = (
{
	IDAnimal: null,
	GUIDAnimal: '',

	CreateDate: false,
	CreatingIDUser: 0,
	UpdateDate: false,
	UpdatingIDUser: 0,
	Deleted: 0,
	DeleteDate: false,
	DeletingIDUser: 0,

	Name: 'Unknown',
	Type: 'Unclassified',

	Metadata: {},
	ExtraData: {}
});

suite
(
	'Meadow-Provider-MySQL',
	function()
	{
		var _SpooledUp = false;

		var getAnimalInsert = function(pName, pType)
		{
			return "INSERT INTO `FableTest` (`IDAnimal`, `GUIDAnimal`, `CreateDate`, `CreatingIDUser`, `UpdateDate`, `UpdatingIDUser`, `Deleted`, `DeleteDate`, `DeletingIDUser`, `Name`, `Type`, `Metadata`, `ExtraDataJSON`) VALUES (NULL, '00000000-0000-0000-0000-000000000000', NOW(), 1, NOW(), 1, 0, NULL, 0, '"+pName+"', '"+pType+"', '{}', '{}'); ";
		};

		var newMeadow = function(pFable)
		{
			return require('../source/Meadow.js')
				.new(pFable || libFable, 'FableTest')
				.setProvider('MySQL')
				.setSchema(_AnimalSchema)
				.setJsonSchema(_AnimalJsonSchema)
				.setDefaultIdentifier('IDAnimal')
				.setDefault(_AnimalDefault)
		};

		suiteSetup
		(
			function(fDone)
			{
				// Only do this for the first test.
				if (!_SpooledUp)
				{
					_SQLConnectionPool = libMySQL.createPool
					(
						{
							connectionLimit: tmpFableSettings.MySQL.ConnectionPoolLimit,
							host: tmpFableSettings.MySQL.Server,
							port: tmpFableSettings.MySQL.Port,
							user: tmpFableSettings.MySQL.User,
							password: tmpFableSettings.MySQL.Password,
							database: tmpFableSettings.MySQL.Database
						}
					);

					// Tear down previous test data
					libAsyncWaterfall(
					[
						function(fCallBack)
						{
							_SQLConnectionPool.query('DROP TABLE IF EXISTS FableTest',
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query("CREATE TABLE IF NOT EXISTS FableTest (IDAnimal INT UNSIGNED NOT NULL AUTO_INCREMENT, GUIDAnimal CHAR(36) NOT NULL DEFAULT '00000000-0000-0000-0000-000000000000', CreateDate DATETIME, CreatingIDUser INT NOT NULL DEFAULT '0', UpdateDate DATETIME, UpdatingIDUser INT NOT NULL DEFAULT '0', Deleted TINYINT NOT NULL DEFAULT '0', DeleteDate DATETIME, DeletingIDUser INT NOT NULL DEFAULT '0', Name CHAR(128) NOT NULL DEFAULT '', Type CHAR(128) NOT NULL DEFAULT '', Metadata LONGTEXT, ExtraDataJSON LONGTEXT, PRIMARY KEY (IDAnimal) );",
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query(getAnimalInsert('Foo Foo', 'Bunny'),
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query(getAnimalInsert('Red Riding Hood', 'Girl'),
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query(getAnimalInsert('Red', 'Dog'),
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query(getAnimalInsert('Spot', 'Dog'),
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						},
						function(fCallBack)
						{
							_SQLConnectionPool.query(getAnimalInsert('Gertrude', 'Frog'),
							function(pErrorUpdate, pResponse) { fCallBack(null); });
						}
					],
						function(pError, pResult)
						{
							// Now continue the tests.
							_SpooledUp = true;
							fDone();
						}
					);
				}
				else
				{
					fDone();
				}
			}
		);

		suiteTeardown((fDone) => {
			_SQLConnectionPool.end(fDone);
		}
		);

		suite
		(
			'Object Sanity',
			function()
			{
				test
				(
					'The MySQL class should initialize itself into a happy little object.',
					function()
					{
						var testMeadow = require('../source/Meadow.js').new(libFable).setProvider('MySQL');
						Expect(testMeadow).to.be.an('object', 'Meadow should initialize as an object directly from the require statement.');
					}
				);
			}
		);
		suite
		(
			'Query Processing',
			function()
			{
				test
				(
					'Create a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow().setIDUser(90210);

						// Ensure this query is "slow"...
						testMeadow.fable.settings.QueryThresholdWarnTime = 1;

						var tmpQuery = testMeadow.query.clone().setLogLevel(5)
							.addRecord({Name:'Blastoise', Type:'Pokemon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('Blastoise');
								Expect(pRecord.CreatingIDUser)
									.to.equal(90210);
								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record with JSON data',
					function(fDone)
					{
						var testMeadow = newMeadow().setIDUser(90210);

						var tmpQuery = testMeadow.query.clone().setLogLevel(5)
							.addRecord({Name:'Moose', Type:'Mammal', Metadata: { habitat: 'forest', weight: 500 }, ExtraData: { endangered: false, population: 'stable' }});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record with JSON data ....
								Expect(pRecord.Name)
									.to.equal('Moose');
								Expect(pRecord.Metadata)
									.to.be.an('object');
								Expect(pRecord.Metadata.habitat)
									.to.equal('forest');
								Expect(pRecord.ExtraData)
									.to.be.an('object');
								Expect(pRecord.ExtraData.endangered)
									.to.equal(false);
								// The storage column should not be exposed on the marshaled record
								Expect(pRecord).to.not.have.property('ExtraDataJSON');
								fDone();
							}
						)
					}
				);
				test
				(
					'New provider format',
					function(fDone)
					{
						let _FableClass = require('fable');
						let _Fable = new _FableClass({
							MySQL:
								{
									// This is queued up for Travis defaults.
									Server: "localhost",
									Port: 33306,
									User: "root",
									Password: "123456789",
									Database: "bookstore",
									ConnectionPoolLimit: 20
								},
							MeadowConnectionMySQLAutoConnect: true
						});
						_Fable.serviceManager.addAndInstantiateServiceType('MeadowMySQLProvider', require('meadow-connection-mysql'));

						var testMeadow = require('../source/Meadow.js')
							.new(_Fable, 'FableTest')
							.setProvider('MySQL')
							.setSchema(_AnimalSchema)
							.setJsonSchema(_AnimalJsonSchema)
							.setDefaultIdentifier('IDAnimal')
							.setDefault(_AnimalDefault);

						testMeadow.setIDUser(90210);

						var tmpQuery = testMeadow.query.addFilter('IDAnimal', 1);

						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.IDAnimal)
									.to.equal(1);
								Expect(pRecord.Name)
									.to.equal('Foo Foo');

								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;

								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with Deleted bit already set',
					function(fDone)
					{
						var testMeadow = newMeadow().setIDUser(90210);

						var tmpQuery = testMeadow.query.clone().setLogLevel(5)
							.setDisableDeleteTracking(true)
							.addRecord({Name:'Blastoise', Type:'Pokemon', Deleted: true});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('Blastoise');
								Expect(pRecord.CreatingIDUser)
									.to.equal(90210);
								fDone();
							}
						)
					}
				);
				test
				(
					'Read a record from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.fable.settings.QueryThresholdWarnTime = 1;

						var tmpQuery = testMeadow.query
							.addFilter('IDAnimal', 1);

						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.IDAnimal)
									.to.equal(1);
								Expect(pRecord.Name)
									.to.equal('Foo Foo');

								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;

								fDone();
							}
						)
					}
				);
				test
				(
					'Read all records from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doReads(testMeadow.query,
							function(pError, pQuery, pRecords)
							{
								// We should have a record ....
								Expect(pRecords[0].IDAnimal)
									.to.equal(1);
								Expect(pRecords[0].Name)
									.to.equal('Foo Foo');
								Expect(pRecords[1].IDAnimal)
									.to.equal(2);
								Expect(pRecords[1].Name)
									.to.equal('Red Riding Hood');
								Expect(pRecords[1].Type)
									.to.equal('Girl');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.fable.settings.QueryThresholdWarnTime = 1;

						var tmpQuery = testMeadow.query
							.addRecord({IDAnimal:2, Type:'Human'});

						testMeadow.doUpdate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Type)
									.to.equal('Human');

								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;

								fDone();
							}
						)
					}
				);
				test
				(
					'Delete a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.fable.settings.QueryThresholdWarnTime = 1;
						var tmpQuery = testMeadow.query.addFilter('IDAnimal',3);

						testMeadow.doDelete(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// It returns the number of rows deleted
								Expect(pRecord)
									.to.equal(1);

								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;

								fDone();
							}
						)
					}
				);
				test
				(
					'Undelete a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.fable.settings.QueryThresholdWarnTime = 1;
						var tmpDeleteQuery = testMeadow.query.addFilter('IDAnimal',5);

						// Make sure the record is deleted!
						testMeadow.doDelete(tmpDeleteQuery,
							function(pDeleteError, pDeleteQuery, pDeleteRecord)
							{
								var tmpQuery = testMeadow.query.addFilter('IDAnimal',5);
								testMeadow.doUndelete(tmpQuery,
									function(pError, pQuery, pRecord)
									{
										// It returns the number of rows deleted
										Expect(pRecord)
											.to.equal(1);

										testMeadow.fable.settings.QueryThresholdWarnTime = 1000;

										fDone();
									});
							});
					}
				);
				test
				(
					'Count all records from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();
						testMeadow.fable.settings.QueryThresholdWarnTime = 1;

						Expect(testMeadow.query.parameters.result.executed)
							.to.equal(false);
						testMeadow.doCount(testMeadow.query,
							function(pError, pQuery, pRecord)
							{
								// There should be 6 records
								Expect(pRecord)
									.to.equal(6);
								Expect(pQuery.parameters.result.executed)
									.to.equal(true);
								testMeadow.fable.settings.QueryThresholdWarnTime = 1000;
								fDone();
							}
						)
					}
				);
				test
				(
					'Perform operations with a schema-based instantiation',
					function(fDone)
					{
						var testMeadow = require('../source/Meadow.js').new(libFable)
							.loadFromPackage(__dirname+'/Animal.json').setProvider('MySQL');

						// Make sure the authentication stuff got loaded
						Expect(testMeadow.schemaFull.authorizer.User)
							.to.be.an('object');
						Expect(testMeadow.schemaFull.authorizer.User.Create)
							.to.equal('Allow');

						var tmpQuery = testMeadow.query
							.addRecord({Name:'Grommet', Type:'Dog'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('Grommet');
								fDone();
							}
						)
					}
				);
			}
		);
		suite
		(
			'Logged Query Processing',
			function()
			{
				test
				(
					'Create a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.setLogLevel(5)
							.addRecord({Name:'MewTwo', Type:'Pokemon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('MewTwo');
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with a predefined GUID',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.setLogLevel(5)
							.addRecord({Name:'MewThree', GUIDAnimal:'0x12345', Type:'Pokemon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('MewThree');
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with a previously predefined GUID -- expect failure',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.setLogLevel(5)
							.addRecord({Name:'MewThree', GUIDAnimal:'0x12345', Type:'Pokemon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError)
									.to.equal("Record with GUID 0x12345 already exists!");
								fDone();
							}
						)
					}
				);
				test
				(
					'Read a record from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.setLogLevel(5)
							.addFilter('IDAnimal', 1);

						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.IDAnimal)
									.to.equal(1);
								Expect(pRecord.Name)
									.to.equal('Foo Foo');
								fDone();
							}
						)
					}
				);
				test
				(
					'Read all records from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doReads(testMeadow.query.setLogLevel(5),
							function(pError, pQuery, pRecords)
							{
								// We should have a record ....
								Expect(pRecords[0].IDAnimal)
									.to.equal(1);
								Expect(pRecords[0].Name)
									.to.equal('Foo Foo');
								Expect(pRecords[1].IDAnimal)
									.to.equal(2);
								Expect(pRecords[1].Name)
									.to.equal('Red Riding Hood');
								Expect(pRecords[1].Type)
									.to.equal('Human');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
								.setLogLevel(5)
								.addRecord({IDAnimal:2, Type:'HumanGirl'});

						testMeadow.doUpdate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Type)
									.to.equal('HumanGirl');
								fDone();
							}
						)
					}
				);
				test
				(
					'Delete a record in the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
								.setLogLevel(5)
								.addFilter('IDAnimal',4);

						testMeadow.doDelete(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// It returns the number of rows deleted
								Expect(pRecord)
									.to.equal(1);
								fDone();
							}
						)
					}
				);
				test
				(
					'Count all records from the database',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doCount(testMeadow.query.setLogLevel(5),
							function(pError, pQuery, pRecord)
							{
								// There should be 8 records
								Expect(pRecord)
									.to.equal(8);
								fDone();
							}
						)
					}
				);
				test
				(
					'Read a record from the database that had a defined GUID',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addFilter('GUIDAnimal', '0x12345');

						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.IDAnimal)
									.to.equal(11);
								Expect(pRecord.Name)
									.to.equal('MewThree');
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with a defined creating user',
					function(fDone)
					{
						var testMeadow = newMeadow();
						var tmpQuery = testMeadow.query
							.setIDUser(800)
							.addRecord({Name:'MewSix', GUIDAnimal:'0x123456', Type:'Pokemon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pRecord.Name)
									.to.equal('MewSix');
								Expect(pRecord.CreatingIDUser)
									.to.equal(800);
								fDone();
							}
						)
					}
				);
			}
		);
		suite
		(
			'The Bad Kind of Query Processing',
			function()
			{
				test
				(
					'Count all records from the database from a nonexistent table',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doCount(testMeadow.query.setScope('BadTable'),
							function(pError, pQuery, pRecord)
							{
								Expect(pError.code)
									.to.equal("ER_NO_SUCH_TABLE");
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with an invalid default identifier',
					function(fDone)
					{
						var testMeadow = newMeadow().setDefaultIdentifier('BadIdentifier');

						var tmpQuery = testMeadow.query
							.addRecord({Name:'Scaley', Type:'Chameleon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have no record because the default id is IDFableTest and our tables identity is IDAnimal
								Expect(pError.code)
									.to.equal('ER_BAD_FIELD_ERROR');
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with the wrong default identifier',
					function(fDone)
					{
						var testMeadow = newMeadow().setDefaultIdentifier('Type');

						var tmpQuery = testMeadow.query
							.addRecord({Name:'Tina', Type:'Chameleon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have no record because the default id is IDFableTest and our tables identity is IDAnimal
								Expect(pError)
									.to.equal('No record found after create.');
								fDone();
							}
						)
					}
				);
				test
				(
					'Create a record in the database with no record',
					function(fDone)
					{
						var testMeadow = newMeadow().setDefaultIdentifier('Type');

						testMeadow.doCreate(testMeadow.query,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have no record because the default id is IDFableTest and our tables identity is IDAnimal
								Expect(pError)
									.to.equal('No record submitted');
								fDone();
							}
						)
					}
				);
				test
				(
					'Read a record from the database with no data returned',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addFilter('IDAnimal', 5000);
						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								Expect(pRecord)
									.to.equal(false);
								fDone();
							}
						)
					}
				);
				test
				(
					'Read records from the database with no data returned',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addFilter('IDAnimal', 5000);

						testMeadow.doReads(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								Expect(pRecord.length)
									.to.equal(0);
								fDone();
							}
						)
					}
				);
				test
				(
					'Read records from the database with an invalid query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addFilter('IDAnimalFarmGeorge', 5000);

						testMeadow.doReads(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								Expect(pError.code)
									.to.equal('ER_BAD_FIELD_ERROR');
								fDone();
							}
						)
					}
				);
				test
				(
					'Read a single record from the database with an invalid query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addFilter('IDAnimalFarmGeorge', 5000);

						testMeadow.doRead(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								Expect(pError.code)
									.to.equal('ER_BAD_FIELD_ERROR');
								fDone();
							}
						)
					}
				);
				test
				(
					'Delete with a bad query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
								.addFilter('IDAnimalHouse',4);

						testMeadow.doDelete(tmpQuery,
							function(pError, pQuery, pRecord)
							{
								Expect(pError.code)
									.to.equal('ER_BAD_FIELD_ERROR');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database with a bad filter',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
								.setLogLevel(5)
								.addRecord({IDAnimal:undefined, Type:'HumanGirl'});

						testMeadow.doUpdate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								// We should have a record ....
								Expect(pError)
									.to.equal('Automated update missing filters... aborting!');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database without passing a record in',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doUpdate(testMeadow.query,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError)
									.to.equal('No record submitted');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database without passing a record in',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.doUpdate(testMeadow.query,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError)
									.to.equal('No record submitted');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database with a bad record passed in (no default identifier)',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addRecord({Name:'Bill'});

						testMeadow.doUpdate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError)
									.to.equal('Automated update missing default identifier');
								fDone();
							}
						)
					}
				);
				test
				(
					'Update a record in the database that does not exist',
					function(fDone)
					{
						var testMeadow = newMeadow();

						var tmpQuery = testMeadow.query
							.addRecord({IDAnimal:983924});

						testMeadow.doUpdate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError)
									.to.equal('No record found to update!');
								fDone();
							}
						)
					}
				);
				test
				(
					'Set a raw Query',
					function(fDone)
					{
						var testMeadow = newMeadow();
						testMeadow.rawQueries.setQuery('Read', 'SELECT Something from SomethingElse;');

						Expect(testMeadow.rawQueries.getQuery('Read'))
							.to.equal('SELECT Something from SomethingElse;');
						fDone();
					}
				);
				test
				(
					'Load a raw Query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.rawQueries.loadQuery('Read', __dirname+ '/Meadow-Provider-MySQL-AnimalReadQuery.sql',
							function(pSuccess)
							{
								Expect(testMeadow.rawQueries.getQuery('Read'))
									.to.contain('SELECT');
								fDone();
							});
					}
				);
				test
				(
					'Load a bad raw Query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.rawQueries.loadQuery('Read', __dirname+ '/Meadow-Provider-MySQL-BADAnimalReadQuery.sql',
							function(pSuccess)
							{
								Expect(testMeadow.rawQueries.getQuery('Read'))
									.to.equal('');
								fDone();
							});
					}
				);
				test
				(
					'Load a raw query with no callback',
					function()
					{
						var testMeadow = newMeadow();

						testMeadow.rawQueries.loadQuery('Read', __dirname+ '/Meadow-Provider-MySQL-AnimalReadQuery.sql');
					}
				);
				test
				(
					'Check for a query that is not there',
					function()
					{
						var testMeadow = newMeadow();
						Expect(testMeadow.rawQueries.getQuery('Read'))
							.to.equal(false);
					}
				);
				test
				(
					'Read a record from a custom query',
					function(fDone)
					{
						var testMeadow = newMeadow();

						testMeadow.rawQueries.loadQuery('Read', __dirname+ '/Meadow-Provider-MySQL-AnimalReadQuery.sql',
							function(pSuccess)
							{
								// Now try to read the record
								testMeadow.doRead(testMeadow.query.addFilter('IDAnimal', 2),
									function(pError, pQuery, pRecord)
									{
										Expect(pRecord.AnimalTypeCustom)
											.to.equal('Bunny');
										fDone();
									}
								)
							});
					}
				);
				test
				(
					'Read records from a custom query, then delete one, then read them again then update and create.',
					function(fDone)
					{
						var testMeadow = newMeadow();
						testMeadow.setDefaultIdentifier('IDAnimal');
						testMeadow.rawQueries.setQuery('Delete', 'DELETE FROM FableTest WHERE IDAnimal = 1;')
						testMeadow.rawQueries.setQuery('Count', 'SELECT 1337 AS RowCount;')
						testMeadow.rawQueries.setQuery('Read', 'SELECT IDAnimal, Type AS AnimalTypeCustom FROM FableTest <%= Where %>')
						testMeadow.rawQueries.setQuery('Update', "UPDATE FableTest SET Type = 'FrogLeg' <%= Where %>")

						// And this, my friends, is why we use async.js
						testMeadow.rawQueries.loadQuery('Reads', __dirname+ '/Meadow-Provider-MySQL-AnimalReadQuery.sql',
							function(pSuccess)
							{
								// Now try to read the record
								testMeadow.doReads(testMeadow.query.addFilter('IDAnimal', 2),
									function(pError, pQuery, pRecords)
									{
										Expect(pRecords[1].AnimalTypeCustom)
											.to.equal('HumanGirl');
										testMeadow.doDelete(testMeadow.query.addFilter('IDAnimal', 2),
											function(pError, pQuery, pRecord)
											{
												// It returns the number of rows deleted
												Expect(pRecord)
													.to.equal(1);
												testMeadow.doCount(testMeadow.query.addFilter('IDAnimal', 2),
													function(pError, pQuery, pRecord)
													{
														// It returns the number of rows deleted
														Expect(pRecord)
															.to.equal(1337);
														var tmpQuery = testMeadow.query
																.addRecord({IDAnimal:5, Type:'Bartfast'});

														testMeadow.doUpdate(tmpQuery,
															function(pError, pQuery, pQueryRead, pRecord)
															{
																// We should have a record ....
																Expect(pRecord.AnimalTypeCustom)
																	.to.equal('Bartfast');
																var tmpQuery = testMeadow.query
																	.addRecord({Name:'Bambi', Type:'CustomSheep'});

																testMeadow.doCreate(tmpQuery,
																	function(pError, pQuery, pQueryRead, pRecord)
																	{
																		// We should have a record ....
																		Expect(pRecord.AnimalTypeCustom)
																			.to.equal('CustomSheep');
																		fDone();
																	}
																)
															}
														)
													}
												)
											}
										)
									}
								)
							}
						);
					}
				);
				test
				(
					'Create a record in the database with bad fields',
					function(fDone)
					{
						var testMeadow = newMeadow();
// NOTE: Bad fields passed in are polluting the schema forever.
						var tmpQuery = testMeadow.query
							.addRecord({Name:'Tina', TypeWriter:'Chameleon'});

						testMeadow.doCreate(tmpQuery,
							function(pError, pQuery, pQueryRead, pRecord)
							{
								Expect(pError.code)
									.to.equal('ER_BAD_FIELD_ERROR');
								fDone();
							}
						)
					}
				);
			}
		);
		suite
		(
			'Values the Driver Cannot Write',
			function()
			{
				// A JSON request can carry this.  Turning it into text throws, which the driver does before it sends anything.
				var _BadValue = { toString:1 };

				var _SinglePool = false;

				// The pool has one connection, so a request that does not give it back leaves the next one without an answer.
				var newSingleConnectionMeadow = function()
				{
					var tmpFable = new (require('fable'))(tmpFableSettings);
					tmpFable.MeadowMySQLConnectionPool = _SinglePool;
					return newMeadow(tmpFable);
				};

				// Run a request with a bad value.  It has to end in an error, once, and the next request has to be answered.
				var expectErrorThenAnswer = function(pMeadow, fRequest, fDone)
				{
					var tmpErrors = [];
					fRequest(pMeadow,
						function(pError)
						{
							tmpErrors.push(pError);
							pMeadow.doCount(pMeadow.query,
								function(pCountError, pCountQuery, pCount)
								{
									Expect(pCount)
										.to.be.above(0);
									Expect(tmpErrors.length)
										.to.equal(1);
									Expect(tmpErrors[0])
										.to.be.an.instanceof(Error);
									fDone();
								}
							)
						}
					)
				};

				// Every query the provider runs, with a bad value in it
				var _Requests = (
				{
					'Create a record': function(pMeadow, fDone)
					{
						pMeadow.doCreate(pMeadow.query.addRecord({Name:_BadValue, Type:'Bad'}), fDone);
					},
					'Create a record with a defined ID': function(pMeadow, fDone)
					{
						pMeadow.doCreate(pMeadow.query.addRecord({IDAnimal:90210, Name:_BadValue, Type:'Bad'}), fDone);
					},
					'Read a record': function(pMeadow, fDone)
					{
						pMeadow.doRead(pMeadow.query.addFilter('Name', _BadValue), fDone);
					},
					'Read a filtered list of records': function(pMeadow, fDone)
					{
						pMeadow.doReads(pMeadow.query.addFilter('Name', _BadValue).setCap(10).setBegin(0), fDone);
					},
					'Count records': function(pMeadow, fDone)
					{
						pMeadow.doCount(pMeadow.query.addFilter('Name', _BadValue), fDone);
					},
					'Update a record': function(pMeadow, fDone)
					{
						pMeadow.doUpdate(pMeadow.query.addRecord({IDAnimal:5, Name:_BadValue}), fDone);
					},
					'Delete a record': function(pMeadow, fDone)
					{
						pMeadow.doDelete(pMeadow.query.addFilter('Name', _BadValue), fDone);
					},
					'Undelete a record': function(pMeadow, fDone)
					{
						pMeadow.doUndelete(pMeadow.query.addFilter('Name', _BadValue), fDone);
					}
				});

				setup
				(
					function()
					{
						_SinglePool = libMySQL.createPool
						(
							{
								connectionLimit: 1,
								host: tmpFableSettings.MySQL.Server,
								port: tmpFableSettings.MySQL.Port,
								user: tmpFableSettings.MySQL.User,
								password: tmpFableSettings.MySQL.Password,
								database: tmpFableSettings.MySQL.Database,
								namedPlaceholders: true
							}
						);
					}
				);
				teardown
				(
					function(fDone)
					{
						_SinglePool.end(fDone);
					}
				);

				Object.keys(_Requests).forEach(
					function(pRequestName)
					{
						// On an open connection an exception ends the process.
						test
						(
							pRequestName + ' on an open connection',
							function(fDone)
							{
								var testMeadow = newSingleConnectionMeadow();

								testMeadow.doCount(testMeadow.query,
									function()
									{
										expectErrorThenAnswer(testMeadow, _Requests[pRequestName], fDone);
									}
								)
							}
						);
						// While the pool opens a connection the driver catches the exception itself, and nobody is told.
						test
						(
							pRequestName + ' on a new connection',
							function(fDone)
							{
								expectErrorThenAnswer(newSingleConnectionMeadow(), _Requests[pRequestName], fDone);
							}
						);
					}
				);

				test
				(
					'Create a list of records with a bad one in it',
					function(fDone)
					{
						var testMeadow = newSingleConnectionMeadow();
						var tmpErrors = [];

						var createRecord = function(pName, fNext)
						{
							testMeadow.doCreate(testMeadow.query.addRecord({Name:pName, Type:'Listed'}),
								function(pError)
								{
									tmpErrors.push(pError);
									fNext();
								}
							)
						};

						createRecord('First',
							function()
							{
								createRecord(_BadValue,
									function()
									{
										createRecord('Third',
											function()
											{
												testMeadow.doReads(testMeadow.query.addFilter('Type', 'Listed'),
													function(pError, pQuery, pRecords)
													{
														Expect(tmpErrors.length)
															.to.equal(3);
														Expect(tmpErrors[1])
															.to.be.an.instanceof(Error);
														// The good ones are there
														Expect(pRecords.map(function(pRecord) { return pRecord.Name; }))
															.to.deep.equal(['First', 'Third']);
														fDone();
													}
												)
											}
										)
									}
								)
							}
						)
					}
				);
				test
				(
					'Upsert a record that is there',
					function(fDone)
					{
						var testMeadow = newSingleConnectionMeadow();

						testMeadow.doRead(testMeadow.query.addFilter('GUIDAnimal', '0x12345'),
							function(pError, pQuery, pRecord)
							{
								testMeadow.doUpdate(testMeadow.query.addRecord({IDAnimal:pRecord.IDAnimal, Name:_BadValue}),
									function(pUpdateError)
									{
										Expect(pUpdateError)
											.to.be.an.instanceof(Error);
										testMeadow.doRead(testMeadow.query.addFilter('GUIDAnimal', '0x12345'),
											function(pError, pQuery, pRecord)
											{
												Expect(pRecord.Name)
													.to.equal('MewThree');
												fDone();
											}
										)
									}
								)
							}
						)
					}
				);
				test
				(
					'Upsert a record that is not there',
					function(fDone)
					{
						var testMeadow = newSingleConnectionMeadow();

						testMeadow.doRead(testMeadow.query.addFilter('GUIDAnimal', '0xUpserted'),
							function(pError, pQuery, pRecord)
							{
								Expect(pRecord)
									.to.equal(false);
								testMeadow.doCreate(testMeadow.query.addRecord({GUIDAnimal:'0xUpserted', Name:_BadValue}),
									function(pCreateError)
									{
										Expect(pCreateError)
											.to.be.an.instanceof(Error);
										testMeadow.doRead(testMeadow.query.addFilter('GUIDAnimal', '0xUpserted'),
											function(pError, pQuery, pRecord)
											{
												Expect(pRecord)
													.to.equal(false);
												fDone();
											}
										)
									}
								)
							}
						)
					}
				);
				test
				(
					'An exception of the caller is not an error of its query',
					function()
					{
						// The driver calls back before query returns when the connection is closed, as this one always does.
						var tmpReleases = 0;
						var tmpConnection = (
						{
							query: function(pBody, pParameters, fCallback) { fCallback(null, []); },
							release: function() { tmpReleases++; }
						});
						var tmpFable = new (require('fable'))(tmpFableSettings);
						tmpFable.MeadowMySQLConnectionPool = { getConnection: function(fCallback) { fCallback(null, tmpConnection); } };
						var testMeadow = newMeadow(tmpFable);

						var tmpAnswers = 0;
						Expect(function()
						{
							testMeadow.provider.Read(testMeadow.query,
								function()
								{
									tmpAnswers++;
									throw new Error('Thrown by the caller');
								}
							)
						}).to.throw('Thrown by the caller');
						Expect(tmpAnswers)
							.to.equal(1);
						Expect(tmpReleases)
							.to.equal(1);
					}
				);
			}
		);
	}
);
