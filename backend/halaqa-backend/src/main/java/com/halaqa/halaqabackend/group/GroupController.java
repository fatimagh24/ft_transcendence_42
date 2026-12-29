package com.halaqa.halaqabackend.group;

import com.halaqa.halaqabackend.common.dto.PageResponse;
import com.halaqa.halaqabackend.group.dto.ApproveResponse;
import com.halaqa.halaqabackend.group.dto.CreateGroupRequest;
import com.halaqa.halaqabackend.group.dto.GroupResponse;
import com.halaqa.halaqabackend.group.dto.GroupUpdateResponse;
import com.halaqa.halaqabackend.group.dto.IdResponse;
import com.halaqa.halaqabackend.group.dto.JoinRequestResponse;
import com.halaqa.halaqabackend.group.dto.LeaveResponse;
import com.halaqa.halaqabackend.group.dto.MemberResponse;
import com.halaqa.halaqabackend.group.dto.RejectResponse;
import com.halaqa.halaqabackend.group.dto.RoleRequest;
import com.halaqa.halaqabackend.group.dto.TransferResponse;
import com.halaqa.halaqabackend.group.dto.UserIdRequest;
import com.halaqa.halaqabackend.security.AuthUser;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.JsonNode;

import java.util.List;

@RestController
public class GroupController {

    private final GroupService groups;
    private final MemberService members;
    private final JoinRequestService requests;

    public GroupController(GroupService groups, MemberService members, JoinRequestService requests) {
        this.groups = groups;
        this.members = members;
        this.requests = requests;
    }

    @GetMapping("/api/groups/{id}")
    public GroupResponse one(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return groups.one(me.id(), id);
    }

    @GetMapping("/api/me/groups")
    public List<GroupResponse> mine(@AuthenticationPrincipal AuthUser me,
                                    @RequestParam(required = false) String sort,
                                    @RequestParam(required = false) String dir) {
        return groups.mine(me.id(), sort, dir);
    }

    @GetMapping("/api/groups")
    public PageResponse<GroupResponse> explore(@AuthenticationPrincipal AuthUser me,
                                               @RequestParam(required = false) String search,
                                               @RequestParam(required = false) String category,
                                               @RequestParam(required = false) String type,
                                               @RequestParam(required = false) String access,
                                               @RequestParam(required = false) String sort,
                                               @RequestParam(required = false) String dir,
                                               @RequestParam(required = false) Integer page,
                                               @RequestParam(required = false) Integer size) {
        return groups.explore(me.id(), search, category, type, access, sort, dir, page, size);
    }

    @PostMapping("/api/groups")
    @ResponseStatus(HttpStatus.CREATED)
    public GroupResponse create(@AuthenticationPrincipal AuthUser me, @RequestBody CreateGroupRequest request) {
        return groups.create(me.id(), request);
    }

    @PatchMapping("/api/groups/{id}")
    public GroupUpdateResponse update(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                      @RequestBody JsonNode body) {
        return groups.update(me.id(), id, body);
    }

    @DeleteMapping("/api/groups/{id}")
    public IdResponse delete(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return groups.delete(me.id(), id);
    }

    @PostMapping("/api/groups/{id}/transfer-ownership")
    public TransferResponse transfer(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                     @RequestBody UserIdRequest request) {
        return groups.transferOwnership(me.id(), id, request.userId());
    }

    @PostMapping("/api/groups/{id}/join")
    public GroupResponse join(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return groups.join(me.id(), id);
    }

    @PostMapping("/api/groups/{id}/leave")
    public LeaveResponse leave(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return groups.leave(me.id(), id);
    }

    @GetMapping("/api/groups/{id}/members")
    public List<MemberResponse> members(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return members.list(me.id(), id);
    }

    @DeleteMapping("/api/groups/{id}/members/{userId}")
    public IdResponse removeMember(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                   @PathVariable String userId) {
        return members.remove(me.id(), id, userId);
    }

    @PatchMapping("/api/groups/{id}/members/{userId}")
    public MemberResponse changeRole(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                     @PathVariable String userId, @RequestBody RoleRequest request) {
        return members.changeRole(me.id(), id, userId, request.role());
    }

    @GetMapping("/api/groups/{id}/join-requests")
    public List<JoinRequestResponse> joinRequests(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return requests.list(me.id(), id);
    }

    @PostMapping("/api/groups/{id}/join-requests")
    public JoinRequestResponse requestJoin(@AuthenticationPrincipal AuthUser me, @PathVariable String id) {
        return requests.request(me.id(), id);
    }

    @PostMapping("/api/groups/{id}/join-requests/{rid}/approve")
    public ApproveResponse approve(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                   @PathVariable String rid) {
        return requests.approve(me.id(), id, rid);
    }

    @PostMapping("/api/groups/{id}/join-requests/{rid}/reject")
    public RejectResponse reject(@AuthenticationPrincipal AuthUser me, @PathVariable String id,
                                 @PathVariable String rid) {
        return requests.reject(me.id(), id, rid);
    }
}
