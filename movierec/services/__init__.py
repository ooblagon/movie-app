"""All database access. Every function takes `conn` first and returns plain dicts/lists in the API's shapes.

While db/ doesn't exist, the bodies use fake_data instead of SQL. To switch a function to MySQL, replace its body
(the docstring says what the SQL should do) and keep the signature and return shape; nothing else changes.
"""


class ServiceError(Exception):
    """An error the API turns into an HTTP response with this status and the message as `detail`."""
    status = 400


class NotFound(ServiceError):
    """A user, movie, genre or country doesn't exist."""
    status = 404


class Conflict(ServiceError):
    """E.g. a username that's already taken. With MySQL, a duplicate key (1062) gives the same 409."""
    status = 409


class Invalid(ServiceError):
    """The request is well-formed but not allowed (e.g. rating an unreleased movie). With MySQL, a trigger or
    procedure that runs SIGNAL SQLSTATE '45000' gives the same 400."""
    status = 400
