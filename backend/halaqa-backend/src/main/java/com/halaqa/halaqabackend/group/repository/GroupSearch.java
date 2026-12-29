package com.halaqa.halaqabackend.group.repository;

import jakarta.persistence.EntityManager;
import jakarta.persistence.Query;
import org.springframework.stereotype.Repository;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

// Explore (§5.3). Native SQL because tags are a Postgres array; the ORDER BY comes from a fixed
// list, never from the request, and every value is a bind parameter.
@Repository
public class GroupSearch {

    public enum Sort { RELEVANT, ACTIVE, NAME, MEMBERS, NEWEST }

    public record Filter(String search, String category, String type, String access) {
    }

    public record Result(List<String> ids, long total, int page) {
    }

    private final EntityManager em;

    public GroupSearch(EntityManager em) {
        this.em = em;
    }

    public Result find(Filter filter, Sort sort, boolean ascending, int page, int size) {
        List<String> where = new ArrayList<>();
        Map<String, Object> params = new HashMap<>();
        if (!filter.search().isEmpty()) {
            where.add("""
                    (lower(g.name) like :q escape '\\' or lower(g.course) like :q escape '\\'
                     or lower(g.category) like :q escape '\\' or lower(g.description) like :q escape '\\'
                     or exists (select 1 from unnest(g.tags) t where lower(t) like :q escape '\\'))""");
            params.put("q", "%" + escapeLike(filter.search().toLowerCase()) + "%");
        }
        addEquals(where, params, "category", filter.category());
        addEquals(where, params, "type", filter.type());
        addEquals(where, params, "membership_type", filter.access());
        String clause = where.isEmpty() ? "" : " where " + String.join(" and ", where);

        Query count = em.createNativeQuery("select count(*) from groups g" + clause);
        params.forEach(count::setParameter);
        long total = ((Number) count.getSingleResult()).longValue();

        // Past the end, the mock answers the last page; so does this.
        int lastPage = total == 0 ? 0 : (int) ((total - 1) / size);
        int safePage = Math.min(page, lastPage);
        Query select = em.createNativeQuery("select g.id from groups g" + clause + " order by "
                + orderBy(sort, ascending, !filter.search().isEmpty()) + ", g.id limit :limit offset :offset");
        params.forEach(select::setParameter);
        select.setParameter("limit", size);
        select.setParameter("offset", safePage * size);
        @SuppressWarnings("unchecked")
        List<String> ids = select.getResultList();
        return new Result(ids, total, safePage);
    }

    private static void addEquals(List<String> where, Map<String, Object> params, String column, String value) {
        if (value != null) {
            where.add("g." + column + " = :" + column);
            params.put(column, value);
        }
    }

    // "relevant": a name match first, then the liveliest groups.
    private static String orderBy(Sort sort, boolean ascending, boolean searching) {
        String dir = ascending ? "asc" : "desc";
        return switch (sort) {
            case RELEVANT -> (searching ? "(lower(g.name) like :q escape '\\') desc, " : "") + "g.last_active_at desc";
            case ACTIVE -> "g.last_active_at " + dir;
            case NAME -> "lower(g.name) " + dir;
            case MEMBERS -> "(select count(*) from group_members m where m.group_id = g.id) " + dir;
            case NEWEST -> "g.created_at " + dir;
        };
    }

    private static String escapeLike(String text) {
        return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_");
    }
}
