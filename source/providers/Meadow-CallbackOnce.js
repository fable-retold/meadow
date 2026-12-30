// ##### Part of the **[retold](https://fable-retold.io/)** system
/**
* @license MIT
* @author <steven@velozo.com>
*/

/**
* Meadow Providers - Calling Back From a Promise
*
* A provider hands a query back by calling its callback.  When it does that from
* inside of a promise and the callback throws, the exception goes to the .catch
* of the provider.  That takes it for an error of the query and hands the same
* query back a second time.
*
* The exception is a mistake in the code that asked, not an error of the query.
* So it is kept out of the promise and thrown again outside of it, where it
* surfaces with its own message and stack, as it does with the other providers.
*/

/**
* Make a provider method hand its query back once, and never lose an exception
* of the callback.
*
* @param {Function} fMethod - The method, such as Create: f(pQuery, fCallback)
* @return {Function} The method to export in its place
*/
var callbackOnce = function (fMethod)
{
	return function (pQuery, fCallback)
	{
		var tmpHandedBack = false;
		var tmpReturned = false;

		var fHandBack = function ()
		{
			if (tmpHandedBack)
			{
				return;
			}
			tmpHandedBack = true;

			if (!tmpReturned)
			{
				// Called back right away, for example without a connection.  There
				// is no promise yet, so an exception goes to whoever called.
				return fCallback.apply(this, arguments);
			}

			try
			{
				// Nothing is returned to the promise: if the callback gave back a
				// promise of its own, its rejection would go the same wrong way.
				fCallback.apply(this, arguments);
			}
			catch (pError)
			{
				setImmediate(function () { throw pError; });
			}
		};

		try
		{
			return fMethod.call(this, pQuery, fHandBack);
		}
		finally
		{
			tmpReturned = true;
		}
	};
};

module.exports = callbackOnce;
