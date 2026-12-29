package com.halaqa.halaqabackend.file.repository;

import com.halaqa.halaqabackend.file.entity.File;
import com.halaqa.halaqabackend.file.entity.FileSource;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface FileRepository extends JpaRepository<File, String> {

    @Query("select f from File f join fetch f.uploadedBy where f.group.id = :groupId and f.source = :source order by f.uploadedAt, f.id")
    List<File> findForGroup(@Param("groupId") String groupId, @Param("source") FileSource source);

    @Query("select count(f) from File f where f.group.id = :groupId and f.source = :source")
    long countForGroup(@Param("groupId") String groupId, @Param("source") FileSource source);

    @Query("select f from File f where f.id = :id and f.group.id = :groupId")
    Optional<File> findInGroup(@Param("id") String id, @Param("groupId") String groupId);
}
