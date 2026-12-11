package com.odooqa.core;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;

/** Read-only JDBC connection for validating Odoo business state directly
 * at the database layer. Never point this at a production database. */
public class DbClient implements AutoCloseable {
    private final Connection connection;

    public DbClient() throws SQLException {
        String host = Config.get("PG_HOST", "localhost");
        String port = Config.get("PG_PORT", "5433");
        String db = Config.get("PG_DB", "odoo_qa");
        String user = Config.get("PG_USER", "odoo");
        String password = Config.get("PG_PASSWORD", "odoo_dev_pw");
        // pgjdbc sends the JVM's default zone ID in the connection startup
        // packet; Postgres 16 rejects the deprecated "Asia/Calcutta" alias
        // (vs. its modern "Asia/Kolkata" name) at that protocol level, before
        // any session-level SET could override it. Force a recognized zone.
        java.util.TimeZone.setDefault(java.util.TimeZone.getTimeZone("UTC"));

        String url = String.format("jdbc:postgresql://%s:%s/%s", host, port, db);
        connection = DriverManager.getConnection(url, user, password);
    }

    public Map<String, Object> queryOne(String sql, Object... params) throws SQLException {
        try (PreparedStatement stmt = connection.prepareStatement(sql)) {
            for (int i = 0; i < params.length; i++) {
                stmt.setObject(i + 1, params[i]);
            }
            try (ResultSet rs = stmt.executeQuery()) {
                if (!rs.next()) {
                    return null;
                }
                Map<String, Object> row = new HashMap<>();
                int columnCount = rs.getMetaData().getColumnCount();
                for (int i = 1; i <= columnCount; i++) {
                    row.put(rs.getMetaData().getColumnName(i), rs.getObject(i));
                }
                return row;
            }
        }
    }

    @Override
    public void close() throws SQLException {
        connection.close();
    }
}
