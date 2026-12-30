/**
* Unit tests for provider handling of values a JSON request can carry but a
* driver (or an in-memory filter) cannot process.
*
* A value such as the object { "toString": 1 } or { "hasOwnProperty": 1 }, a
* structure too deep to serialise, or an unquotable column name must become the
* query's error -- it must never end the process.
*
* An exception in the caller's own callback is not an error of the query.  The
* query is handed back once, and the exception surfaces as it was thrown.
*
* Each provider runs against a stand-in for its driver, so these tests need no
* database and no driver module.
*
* @license MIT
* @author <steven@velozo.com>
*/
const Chai = require('chai');
const Expect = Chai.expect;

const libMeadow = require('../source/Meadow.js');
const libFable = require('fable');

const _Schema =
[
	{ Column: 'IDAnimal', Type: 'AutoIdentity' },
	{ Column: 'GUIDAnimal', Type: 'AutoGUID' },
	{ Column: 'CreateDate', Type: 'CreateDate' },
	{ Column: 'CreatingIDUser', Type: 'CreateIDUser' },
	{ Column: 'UpdateDate', Type: 'UpdateDate' },
	{ Column: 'UpdatingIDUser', Type: 'UpdateIDUser' },
	{ Column: 'Deleted', Type: 'Deleted' },
	{ Column: 'DeletingIDUser', Type: 'DeleteIDUser' },
	{ Column: 'DeleteDate', Type: 'DeleteDate' },
	{ Column: 'Name', Type: 'String', Size: '128' }
];
const _Record = { IDAnimal: 1, GUIDAnimal: 'guid-one-one', Name: 'One', Deleted: 0 };

// A value too deeply nested for the driver/serialiser to walk without overflow.
const deepArray = function (pLevels)
{
	var tmpValue = 1;
	for (var i = 0; i < pLevels; i++)
	{
		tmpValue = [ tmpValue ];
	}
	return tmpValue;
};

const newFable = function ()
{
	return new libFable({ Product: 'MeadowMalformedValueTest', LogStreams: [ { streamtype: 'console', level: 'fatal' } ] });
};
const newDAL = function (pFable, pProvider)
{
	return libMeadow.new(pFable, 'Animal').setProvider(pProvider).setDefaultIdentifier('IDAnimal').setSchema(_Schema);
};

suite
(
	'Meadow Providers - Malformed Values',
	function ()
	{
		this.timeout(5000);

		suite
		(
			'RocksDB',
			function ()
			{
				var stub = function (pFable, pRecords, pRawValues)
				{
					var tmpStore = new Map((pRecords || [ _Record ]).map(function (pRecord) { return [ 'M-E-Animal-' + pRecord.GUIDAnimal, JSON.stringify(pRecord) ]; }).concat(Object.entries(pRawValues || {})));
					pFable.MeadowRocksDBProvider =
					{
						connected: true,
						db:
						{
							get: function (pKey, fCB) { var tmpValue = tmpStore.get(String(pKey)); setImmediate(function () { return (tmpValue === undefined) ? fCB(new Error('NotFound')) : fCB(null, Buffer.from(tmpValue)); }); },
							put: function (pKey, pValue, fCB) { tmpStore.set(pKey, pValue); setImmediate(fCB, null); },
							batch: function (pOps, fCB) { pOps.forEach(function (pOp) { tmpStore.set(pOp.key, pOp.value); }); setImmediate(fCB, null); },
							iterator: function (pRange)
							{
								var tmpKeys = Array.from(tmpStore.keys()).filter(function (pKey) { return (pKey >= pRange.gte) && (pKey < pRange.lt); });
								return {
									next: function (fCB) { setImmediate(function () { var tmpKey = tmpKeys.shift(); return (tmpKey === undefined) ? fCB() : fCB(null, tmpKey, tmpStore.get(tmpKey)); }); },
									end: function (fCB) { setImmediate(fCB); }
								};
							}
						}
					};
					return tmpStore;
				};

				test
				(
					'a filter value that cannot be compared becomes the query error',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addFilter('Name', { toString: 1 });
						newDAL(tmpFable, 'RocksDB').provider.Read(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
							return fDone();
						});
					}
				);

				test
				(
					'a record too deep to serialise becomes the query error on create',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addRecord({ Name: deepArray(20000) });
						newDAL(tmpFable, 'RocksDB').provider.Create(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
							return fDone();
						});
					}
				);

				test
				(
					'a value too deep to serialise becomes the query error on update',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addRecord({ IDAnimal: 1, Name: deepArray(20000) }).addFilter('IDAnimal', 1);
						newDAL(tmpFable, 'RocksDB').provider.Update(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
							return fDone();
						});
					}
				);

				test
				(
					'a stored value that cannot be compared becomes the query error on a sorted read',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable, [ _Record, { IDAnimal: 2, GUIDAnimal: 'guid-two-two', Name: { toString: 1 }, Deleted: 0 } ]);
						var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addSort({ Column: 'Name', Direction: 'Ascending' });
						newDAL(tmpFable, 'RocksDB').provider.Read(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
							return fDone();
						});
					}
				);

				// A record that was stored by something with a larger stack, for example
				var _StoredTooDeep = '{"IDAnimal":2,"GUIDAnimal":"guid-two-two","Deleted":0,"Name":' + '['.repeat(20000) + ']'.repeat(20000) + '}';

				[ 'Delete', 'Undelete' ].forEach(function (pMethod)
				{
					test
					(
						'a stored record too deep to serialise becomes the query error on ' + pMethod.toLowerCase(),
						function (fDone)
						{
							var tmpFable = newFable();
							stub(tmpFable, [ _Record ], { 'M-E-Animal-guid-two-two': _StoredTooDeep });
							var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addFilter('IDAnimal', 2);
							newDAL(tmpFable, 'RocksDB').provider[pMethod](tmpQuery, function ()
							{
								Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
								Expect(tmpQuery.parameters.result.value).to.equal(false);
								return fDone();
							});
						}
					);
				});

				test
				(
					'a field literally named hasOwnProperty is stored like any other',
					function (fDone)
					{
						var tmpFable = newFable();
						var tmpStore = stub(tmpFable);
						var tmpDAL = newDAL(tmpFable, 'RocksDB');
						var tmpCreate = tmpDAL.query.clone().addRecord({ GUIDAnimal: 'guid-new', Name: 'New', hasOwnProperty: 1 });
						tmpDAL.provider.Create(tmpCreate, function ()
						{
							Expect(tmpCreate.parameters.result.error).to.equal(null);
							Expect(JSON.parse(tmpStore.get('M-E-Animal-guid-new'))).to.include({ Name: 'New', hasOwnProperty: 1 });

							var tmpUpdate = tmpDAL.query.clone().addRecord({ IDAnimal: 1, Name: 'Changed', hasOwnProperty: 2 }).addFilter('IDAnimal', 1);
							tmpDAL.provider.Update(tmpUpdate, function ()
							{
								Expect(tmpUpdate.parameters.result.error).to.equal(null);
								Expect(JSON.parse(tmpStore.get('M-E-Animal-guid-one-one'))).to.include({ Name: 'Changed', hasOwnProperty: 2 });
								return fDone();
							});
						});
					}
				);

				[ 'Delete', 'Undelete' ].forEach(function (pMethod)
				{
					test
					(
						pMethod + ' still changes the records it is for, and only those',
						function (fDone)
						{
							var tmpFable = newFable();
							var tmpBefore = (pMethod === 'Delete') ? 0 : 1;
							var tmpStore = stub(tmpFable, [ 'one', 'two' ].map(function (pName, pIndex) { return { IDAnimal: pIndex + 1, GUIDAnimal: 'guid-' + pName, Name: pName, Deleted: tmpBefore }; }));
							var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addFilter('IDAnimal', 2);
							newDAL(tmpFable, 'RocksDB').provider[pMethod](tmpQuery, function ()
							{
								Expect(tmpQuery.parameters.result.error).to.equal(null);
								Expect(tmpQuery.parameters.result.value).to.equal(1);
								Expect(JSON.parse(tmpStore.get('M-E-Animal-guid-one')).Deleted).to.equal(tmpBefore);
								Expect(JSON.parse(tmpStore.get('M-E-Animal-guid-two'))).to.include({ Name: 'two', Deleted: 1 - tmpBefore });
								Expect(JSON.parse(tmpStore.get('M-E-Animal-guid-two'))).to.not.have.property('_rocksdb_key');
								return fDone();
							});
						}
					);
				});

				test
				(
					'a sorted read with a cap still gives the first records in order',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable, [ 'Cat', 'Ant', 'Bee' ].map(function (pName, pIndex) { return { IDAnimal: pIndex + 1, GUIDAnimal: 'guid-' + pName, Name: pName, Deleted: 0 }; }));
						var tmpQuery = newDAL(tmpFable, 'RocksDB').query.clone().addSort({ Column: 'Name', Direction: 'Ascending' }).setCap(2);
						newDAL(tmpFable, 'RocksDB').provider.Read(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.equal(null);
							Expect(tmpQuery.parameters.result.value.map(function (pRecord) { return pRecord.Name; })).to.deep.equal([ 'Ant', 'Bee' ]);
							return fDone();
						});
					}
				);
			}
		);

		suite
		(
			'MongoDB',
			function ()
			{
				var stub = function (pFable)
				{
					var tmpCollection =
					{
						insertOne: function () { return Promise.resolve({ insertedId: 1 }); },
						findOneAndUpdate: function () { return Promise.resolve({ seq: 2, value: { seq: 2 } }); }
					};
					pFable.MeadowMongoDBProvider = { connected: true, pool: { collection: function () { return tmpCollection; } } };
				};

				test
				(
					'a field literally named hasOwnProperty does not crash create',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'MongoDB').query.clone().addRecord({ Name: 'x', hasOwnProperty: 1 });
						newDAL(tmpFable, 'MongoDB').provider.Create(tmpQuery, function ()
						{
							Expect(String(tmpQuery.parameters.result.error)).to.not.match(/hasOwnProperty/);
							return fDone();
						});
					}
				);
			}
		);

		suite
		(
			'DGraph',
			function ()
			{
				var stub = function (pFable)
				{
					var fTxn = function ()
					{
						return {
							query: function () { return Promise.resolve({ data: { records: [ Object.assign({ uid: '0x1' }, _Record) ], Animal: [ _Record ], counter: [ { uid: '0x2', seq: 1, counter_value: 1 } ], count: [ { count: 1 } ] } }); },
							mutate: function () { return Promise.resolve({ data: { uids: {} } }); },
							commit: function () { return Promise.resolve({}); },
							discard: function () { return Promise.resolve({}); }
						};
					};
					pFable.MeadowDGraphProvider = { connected: true, pool: { newTxn: fTxn } };
				};

				test
				(
					'a field literally named hasOwnProperty does not crash create',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'DGraph').query.clone().addRecord({ Name: 'x', hasOwnProperty: 1 });
						newDAL(tmpFable, 'DGraph').provider.Create(tmpQuery, function ()
						{
							Expect(String(tmpQuery.parameters.result.error)).to.not.match(/hasOwnProperty/);
							return fDone();
						});
					}
				);
			}
		);

		suite
		(
			'MSSQL',
			function ()
			{
				// A stand-in prepared statement whose input() rejects an
				// unquotable parameter name, exactly as the real driver does.
				var stub = function (pFable)
				{
					pFable.MeadowMSSQLProvider =
					{
						connected: true,
						MSSQL: { Max: 'max', VarChar: function () { return {}; }, Char: function () { return {}; }, Decimal: function () { return {}; } },
						get preparedStatement()
						{
							return {
								input: function (pName) { if (!/^[A-Za-z0-9_@#$]+$/.test(pName)) { throw new Error("Invalid parameter name '" + pName + "'. Parameter names may only contain identifier characters"); } },
								prepare: function (pSQL, fCB) { setImmediate(fCB, null); },
								execute: function (pParameters, fCB) { setImmediate(fCB, null, { recordset: [ { value: 1 } ] }); },
								unprepare: function (fCB) { setImmediate(fCB, null); }
							};
						}
					};
				};

				test
				(
					'an unquotable column name becomes the query error, not a crash',
					function (fDone)
					{
						var tmpFable = newFable();
						stub(tmpFable);
						var tmpQuery = newDAL(tmpFable, 'MSSQL').query.clone().addRecord({ 'Some Name': 'x' });
						newDAL(tmpFable, 'MSSQL').provider.Create(tmpQuery, function ()
						{
							Expect(tmpQuery.parameters.result.error).to.be.an.instanceof(Error);
							return fDone();
						});
					}
				);
			}
		);

		// These providers call back from inside of a promise.  An exception in the callback goes to that promise first, and
		// unless the provider takes care of it, the query is handed back twice or nobody hears of the exception.
		suite
		(
			'An exception in the callback of a query',
			function ()
			{
				var _Mistake = new Error('a mistake in the code that asked');

				// Stand-ins that answer every method with a success
				var _StandIns =
				{
					MongoDB: function (pFable)
					{
						var fList = function () { return { toArray: function () { return Promise.resolve([ _Record ]); } }; };
						var fChange = function () { return Promise.resolve({ modifiedCount: 1, deletedCount: 1 }); };
						var tmpCollection =
						{
							insertOne: function () { return Promise.resolve({ insertedId: 1 }); },
							findOneAndUpdate: function () { return Promise.resolve({ seq: 2 }); },
							find: fList,
							aggregate: fList,
							updateMany: fChange,
							deleteMany: fChange,
							countDocuments: function () { return Promise.resolve(1); }
						};
						pFable.MeadowMongoDBProvider = { connected: true, pool: { collection: function () { return tmpCollection; } } };
					},
					DGraph: function (pFable)
					{
						// Whatever a query calls its result, there is one node in it.
						var tmpData = new Proxy({}, { get: function () { return [ Object.assign({ uid: '0x1', total: 1 }, _Record) ]; } });
						var fTransaction = function ()
						{
							return {
								query: function () { return Promise.resolve({ data: tmpData }); },
								mutate: function () { return Promise.resolve({ data: { uids: { new: '0x2' } } }); },
								commit: function () { return Promise.resolve({}); },
								discard: function () { return Promise.resolve({}); }
							};
						};
						pFable.MeadowDGraphProvider = { connected: true, pool: { newTxn: fTransaction } };
					},
					Oracle: function (pFable)
					{
						var tmpConnection =
						{
							execute: function () { return Promise.resolve({ rows: [ _Record ], rowsAffected: 1, outBinds: { RETURNING_ID: [ 1 ] } }); },
							close: function () { return Promise.resolve(); }
						};
						pFable.MeadowOracleProvider =
						{
							connected: true,
							oracledb: { OUT_FORMAT_OBJECT: 4002, CLOB: 2017, DB_TYPE_TIMESTAMP: 2012, BIND_OUT: 3003, NUMBER: 2010 },
							options: {},
							// The connection module calls back from inside of a promise as well.
							getConnection: function (fCallback) { Promise.resolve(tmpConnection).then(function (pConnection) { return fCallback(null, pConnection); }).catch(fCallback); }
						};
					}
				};

				var _Queries =
				{
					Create: function (pQuery) { return pQuery.addRecord({ Name: 'Plain' }); },
					Read: function (pQuery) { return pQuery.addFilter('IDAnimal', 1); },
					Update: function (pQuery) { return pQuery.addRecord({ IDAnimal: 1, Name: 'Plain' }).addFilter('IDAnimal', 1); },
					Delete: function (pQuery) { return pQuery.addFilter('IDAnimal', 1); },
					Undelete: function (pQuery) { return pQuery.addFilter('IDAnimal', 1); },
					Count: function (pQuery) { return pQuery; }
				};

				// Run something, and get what nobody caught until shortly after the first of it.  Mocha listens for the same
				// events and would fail the test, so its listeners step aside for that time.
				var collectUncaught = function (fRun, fComplete)
				{
					var tmpUncaught = [];
					var tmpEvents = [ 'uncaughtException', 'unhandledRejection' ];
					var tmpListeners = tmpEvents.map(function (pEvent) { return process.listeners(pEvent); });
					var fCollect = function (pError) { tmpUncaught.push(pError); };
					tmpEvents.forEach(function (pEvent) { process.removeAllListeners(pEvent); process.on(pEvent, fCollect); });

					var tmpRounds = 0;
					var fWait = function ()
					{
						tmpRounds++;
						if ((tmpUncaught.length < 1) && (tmpRounds < 50))
						{
							return setTimeout(fWait, 10);
						}
						return setTimeout(
							function ()
							{
								tmpEvents.forEach(function (pEvent, pIndex)
								{
									process.removeAllListeners(pEvent);
									tmpListeners[pIndex].forEach(function (fListener) { process.on(pEvent, fListener); });
								});
								return fComplete(tmpUncaught);
							}, 10);
					};
					setTimeout(fWait, 0);
					fRun();
				};

				Object.keys(_StandIns).forEach(function (pProvider)
				{
					Object.keys(_Queries).forEach(function (pMethod)
					{
						test
						(
							pProvider + ' ' + pMethod + ': surfaces as it was thrown, and the query is handed back once',
							function (fDone)
							{
								var tmpFable = newFable();
								_StandIns[pProvider](tmpFable);
								var tmpDAL = newDAL(tmpFable, pProvider);
								var tmpQuery = _Queries[pMethod](tmpDAL.query.clone());
								var tmpAnswers = [];
								collectUncaught
								(
									function ()
									{
										tmpDAL.provider[pMethod](tmpQuery, function ()
										{
											tmpAnswers.push(tmpQuery.parameters.result.value);
											throw _Mistake;
										});
									},
									function (pUncaught)
									{
										Expect(tmpAnswers.length).to.equal(1);
										Expect(pUncaught.length).to.equal(1);
										Expect(pUncaught[0]).to.equal(_Mistake);
										// The query went well, and that stays its result.
										Expect(tmpQuery.parameters.result.error).to.not.be.ok;
										Expect(tmpQuery.parameters.result.value).to.equal(tmpAnswers[0]);
										return fDone();
									}
								);
							}
						);
					});

					test
					(
						pProvider + ': the same goes for an async callback that is rejected',
						function (fDone)
						{
							var tmpFable = newFable();
							_StandIns[pProvider](tmpFable);
							var tmpDAL = newDAL(tmpFable, pProvider);
							var tmpAnswers = 0;
							collectUncaught
							(
								function ()
								{
									tmpDAL.provider.Read(tmpDAL.query.clone(), function ()
									{
										tmpAnswers++;
										return Promise.reject(_Mistake);
									});
								},
								function (pUncaught)
								{
									Expect(tmpAnswers).to.equal(1);
									Expect(pUncaught.length).to.equal(1);
									Expect(pUncaught[0]).to.equal(_Mistake);
									return fDone();
								}
							);
						}
					);

					test
					(
						pProvider + ': goes straight to the caller when there is no connection to wait for',
						function ()
						{
							var tmpDAL = newDAL(newFable(), pProvider);
							Expect(function ()
							{
								tmpDAL.provider.Read(tmpDAL.query.clone(), function () { throw _Mistake; });
							}).to.throw(_Mistake);
						}
					);
				});
			}
		);
	}
);
