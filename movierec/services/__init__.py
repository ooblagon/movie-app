"""All database access. Every function takes `conn` first and returns plain dicts/lists in the API's shapes.

While db/ doesn't exist, the bodies use fake_data instead of SQL. To switch a function to MySQL, replace its body
(the docstring says what the SQL should do) and keep the signature and return shape; nothing else changes.
"""


class NotFound(Exception):
    """A user, movie, genre or country doesn't exist. The API turns it into a 404."""
